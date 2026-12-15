import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { sendNotification, WebPushError } from 'web-push'
import { REMINDER_SETTINGS, type ReminderMessage } from './reminders.rules'

/** Where to send one push message: a row of `push_subscriptions`, or the fields that matter. */
export interface PushTarget {
  endpoint: string
  p256dh: string
  auth: string
}

/**
 * What came of sending: `sent`; `gone` when the push service says the browser unsubscribed
 * or the subscription expired (the row should be deleted); `failed` for anything else, which
 * is worth another try later.
 */
export type SendOutcome = 'sent' | 'gone' | 'failed'

/**
 * Sends Web Push messages with the `web-push` package, signed with the server's VAPID keys
 * from backend/.env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (a mailto: or https:
 * address the push services can reach the sender at). `npm run make-vapid-keys` writes them.
 *
 * Without all three, reminders are simply not set up: `publicKey` is null, the browser is
 * told so, and nothing is sent. The specs mock `web-push`, so they never reach a push service.
 */
@Injectable()
export class PushSender {
  private readonly logger = new Logger(PushSender.name)
  private readonly vapid: { subject: string; publicKey: string; privateKey: string } | null

  constructor(config: ConfigService) {
    const read = (name: string) => config.get<string>(name)?.trim() || null
    const publicKey = read('VAPID_PUBLIC_KEY')
    const privateKey = read('VAPID_PRIVATE_KEY')
    const subject = read('VAPID_SUBJECT')
    this.vapid = publicKey && privateKey && subject ? { subject, publicKey, privateKey } : null
  }

  /** The key browsers subscribe with (applicationServerKey), or null when not set up. */
  get publicKey(): string | null {
    return this.vapid?.publicKey ?? null
  }

  /** Sends `message` to one browser, where the service worker shows it (src/sw/sw.ts). */
  async send(target: PushTarget, message: ReminderMessage): Promise<SendOutcome> {
    if (!this.vapid) return 'failed'
    try {
      await sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        JSON.stringify(message),
        {
          vapidDetails: this.vapid,
          // A phone that is off for longer than the gap between two reminders gets none of
          // the old one: the next reminder will say how many words are due by then.
          TTL: REMINDER_SETTINGS.minHoursBetween * 60 * 60,
          // A reminder still waiting at the push service is replaced by a newer one.
          topic: 'review-reminder',
        },
      )
      return 'sent'
    } catch (error) {
      if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
        return 'gone'
      }
      const status = error instanceof WebPushError ? ` (${error.statusCode})` : ''
      this.logger.warn(`A reminder could not be sent${status}: ${(error as Error).message}`)
      return 'failed'
    }
  }
}
