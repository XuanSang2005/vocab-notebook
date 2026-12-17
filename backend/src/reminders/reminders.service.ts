import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, MoreThanOrEqual, type Repository } from 'typeorm'
import { ReviewCard } from '../reviews/review-card.entity'
import { ReviewLog } from '../reviews/review-log.entity'
import { ReviewClock } from '../reviews/review-scheduler'
import { Word } from '../words/word.entity'
import type { SubscriptionDto } from './dto/subscription.dto'
import { PushSender } from './push-sender'
import { PushSubscription } from './push-subscription.entity'
import {
  isQuietTime,
  type LastReminder,
  REMINDER_MESSAGES,
  REMINDER_SETTINGS,
  reminderMessage,
  shouldRemind,
} from './reminders.rules'

/**
 * Review reminders: keeps the browsers that asked for them (`push_subscriptions`), and sends
 * each person a push message when words are due (`sendDueReminders`, run by
 * ReminderScheduler). Whether and what to send is decided by reminders.rules.ts; this class
 * gathers the facts and does the sending. The controller calls it; it knows nothing of HTTP.
 *
 * Ownership: a subscription is its user's; due words are counted from the user's own words
 * (filtered by `userId`), and cards and answers are only read for the ids of those words.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name)

  constructor(
    @InjectRepository(PushSubscription)
    private readonly subscriptions: Repository<PushSubscription>,
    @InjectRepository(Word) private readonly words: Repository<Word>,
    @InjectRepository(ReviewCard) private readonly cards: Repository<ReviewCard>,
    @InjectRepository(ReviewLog) private readonly logs: Repository<ReviewLog>,
    private readonly sender: PushSender,
    private readonly clock: ReviewClock,
  ) {}

  /** The key browsers subscribe with, or null when reminders are not set up on this server. */
  publicKey(): string | null {
    return this.sender.publicKey
  }

  /**
   * Keeps a browser's subscription for `userId`. The same browser subscribing again updates
   * its row, and if someone else signed in on it since, the reminders become theirs.
   * Throws ServiceUnavailableException (503) when reminders are not set up.
   */
  async subscribe(userId: string, body: SubscriptionDto): Promise<void> {
    if (!this.sender.publicKey) throw new ServiceUnavailableException(REMINDER_MESSAGES.notSetUp)
    await this.subscriptions.upsert(
      { userId, endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth },
      { conflictPaths: ['endpoint'] },
    )
  }

  /** Forgets a browser's subscription, if it is `userId`'s. Nothing happens otherwise. */
  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    await this.subscriptions.delete({ userId, endpoint })
  }

  /**
   * Sends a reminder to everyone who should get one now (see `shouldRemind`), on every device
   * they subscribed. Subscriptions the push service calls gone are deleted. A person counts
   * as reminded once at least one of their devices got it; if none could be reached, the next
   * run tries again. One person's trouble never stops the others' reminders.
   *
   * Once `stop` is aborted (the server is shutting down), it finishes the person it is on and
   * stops before the next: the people not reached yet are reminded by the next run.
   */
  async sendDueReminders(stop?: AbortSignal): Promise<void> {
    const now = this.clock.now()
    // At night nobody is reminded: no need to read anything.
    if (!this.sender.publicKey || isQuietTime(now)) return

    const byUser = new Map<string, PushSubscription[]>()
    for (const row of await this.subscriptions.find()) {
      byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row])
    }

    for (const [userId, devices] of byUser) {
      if (stop?.aborted) return
      try {
        await this.remindIfDue(userId, devices, now)
      } catch (error) {
        this.logger.error(`Reminders for one person failed: ${(error as Error).message}`)
      }
    }
  }

  /** Sends `userId` a reminder on each of `devices` if they should get one at `now`. */
  private async remindIfDue(userId: string, devices: PushSubscription[], now: Date) {
    const wordIds = (await this.words.find({ select: { id: true }, where: { userId } })).map(
      (word) => word.id,
    )
    const dueNow = await this.countDue(wordIds, now)
    if (dueNow === 0) return

    const lastReminder = lastReminderOf(devices)
    // Answers since the last reminder, or in the last hour, whichever reaches further back.
    const recent = new Date(now.getTime() - REMINDER_SETTINGS.recentReviewMinutes * 60_000)
    const since = lastReminder && lastReminder.at < recent ? lastReminder.at : recent
    const lastReviewAt = await this.lastReviewSince(wordIds, since)
    if (!shouldRemind({ now, dueNow, lastReminder, lastReviewAt })) return

    const message = reminderMessage(dueNow)
    let reached = false
    for (const device of devices) {
      const outcome = await this.sender.send(device, message)
      if (outcome === 'gone') await this.subscriptions.delete({ id: device.id })
      if (outcome === 'sent') reached = true
    }
    if (reached) {
      await this.subscriptions.update({ userId }, { lastRemindedAt: now, lastRemindedDue: dueNow })
    }
  }

  // ---------------------------------------------------------------------------------------
  // Database reads. Only ever for the ids of the person's own words (see remindIfDue).
  // ---------------------------------------------------------------------------------------

  /** How many of these words are due at `now`: reviewed before, and due at or before it. */
  private async countDue(wordIds: string[], now: Date): Promise<number> {
    if (wordIds.length === 0) return 0
    const cards = await this.cards.find({
      select: { wordId: true, due: true },
      where: { wordId: In(wordIds) },
    })
    return cards.filter((card) => card.due <= now).length
  }

  /** When one of these words was last answered about, since `since`; null when not since. */
  private async lastReviewSince(wordIds: string[], since: Date): Promise<Date | null> {
    if (wordIds.length === 0) return null
    const answers = await this.logs.find({
      select: { reviewedAt: true },
      where: { wordId: In(wordIds), reviewedAt: MoreThanOrEqual(since) },
    })
    const latest = Math.max(...answers.map((answer) => answer.reviewedAt.getTime()))
    return answers.length > 0 ? new Date(latest) : null
  }
}

/** The person's last reminder: the latest of their devices' (a new device has none). */
function lastReminderOf(devices: PushSubscription[]): LastReminder | null {
  let last: LastReminder | null = null
  for (const device of devices) {
    if (device.lastRemindedAt && (!last || device.lastRemindedAt > last.at)) {
      last = { at: device.lastRemindedAt, dueNow: device.lastRemindedDue ?? 0 }
    }
  }
  return last
}
