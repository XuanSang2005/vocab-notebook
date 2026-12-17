import {
  type BeforeApplicationShutdown,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common'
import { DataSource, type QueryRunner } from 'typeorm'
import { PushSender } from './push-sender'
import { REMINDER_SETTINGS } from './reminders.rules'
import { RemindersService } from './reminders.service'

/**
 * The key of the PostgreSQL advisory lock a reminder run holds. Any fixed number does, as long
 * as nothing else in the database locks the same one; this one spells "remind" on a phone pad.
 */
export const REMINDER_LOCK_KEY = 736_463

/**
 * Runs the reminders every `checkEveryMinutes` minutes while the server is up. A plain
 * interval is enough for one job (no @nestjs/schedule). It starts only when the VAPID keys are
 * set, and a run that is still going when the next is due makes that one skip its turn.
 *
 * Several copies of the backend may run (behind a load balancer, or during a deploy): each run
 * first takes a PostgreSQL advisory lock, and a copy that cannot get it skips its turn, so only
 * one copy sends at a time and nobody gets the same reminder twice. The lock is a session lock,
 * held on one connection of the pool for the whole run and given back on that same connection.
 *
 * When the server shuts down, the timer stops and a run in progress is asked to stop after the
 * person it is on; shutdown waits for it, so the database is still there while it finishes.
 */
@Injectable()
export class ReminderScheduler implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger(ReminderScheduler.name)
  private timer: NodeJS.Timeout | null = null
  /** The run in progress, if any: shutdown waits for it. */
  private running: Promise<void> | null = null
  /** Aborted when the server shuts down: no run starts after, and the one going stops early. */
  private readonly stopping = new AbortController()

  constructor(
    private readonly reminders: RemindersService,
    private readonly sender: PushSender,
    private readonly dataSource: DataSource,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.sender.publicKey) {
      this.logger.log('Review reminders are off: set the VAPID keys in backend/.env to send them.')
      return
    }
    this.timer = setInterval(() => void this.run(), REMINDER_SETTINGS.checkEveryMinutes * 60_000)
    // The server stopping is not held up by the next run being due.
    this.timer.unref()
  }

  /**
   * Stops the job, and waits for a run in progress. This is before the app's shutdown proper,
   * where TypeORM closes the database connections the run still needs.
   */
  async beforeApplicationShutdown(): Promise<void> {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.stopping.abort()
    await this.running
  }

  /**
   * One run of the reminders, unless one is going already or the server is shutting down.
   * Never throws, so the interval keeps going.
   */
  async run(): Promise<void> {
    if (this.running || this.stopping.signal.aborted) return
    this.running = this.runWithLock()
    try {
      await this.running
    } finally {
      this.running = null
    }
  }

  /** Sends the reminders if this copy of the backend gets the lock; skips its turn if not. */
  private async runWithLock(): Promise<void> {
    let connection: QueryRunner | null = null
    try {
      connection = this.dataSource.createQueryRunner()
      await connection.connect()
      const [{ locked }] = await connection.query('SELECT pg_try_advisory_lock($1) AS locked', [
        REMINDER_LOCK_KEY,
      ])
      if (!locked) {
        this.logger.debug('Another copy of the backend is sending the reminders: skipping.')
        return
      }
      try {
        await this.reminders.sendDueReminders(this.stopping.signal)
      } finally {
        // Unlocking fails only when the connection broke, and then its session ended, which
        // is when PostgreSQL drops the session's locks anyway.
        await connection.query('SELECT pg_advisory_unlock($1) AS unlocked', [REMINDER_LOCK_KEY])
      }
    } catch (error) {
      this.logger.error(`Sending reminders failed: ${(error as Error).message}`)
    } finally {
      await connection?.release()
    }
  }
}
