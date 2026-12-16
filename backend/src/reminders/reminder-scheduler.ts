import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common'
import { PushSender } from './push-sender'
import { REMINDER_SETTINGS } from './reminders.rules'
import { RemindersService } from './reminders.service'

/**
 * Runs the reminders every `checkEveryMinutes` minutes while the server is up. A plain
 * interval is enough for one job (no @nestjs/schedule). It starts only when the VAPID keys are
 * set, and a run that is still going when the next is due makes that one skip its turn.
 *
 * Reminders go out from the server process itself, so with several copies of the backend
 * running, each would send them: run one, or move this to a single worker first.
 */
@Injectable()
export class ReminderScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ReminderScheduler.name)
  private timer: NodeJS.Timeout | null = null
  private running = false

  constructor(
    private readonly reminders: RemindersService,
    private readonly sender: PushSender,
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

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** One run of the reminders; never throws, so the interval keeps going. */
  async run(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      await this.reminders.sendDueReminders()
    } catch (error) {
      this.logger.error(`Sending reminders failed: ${(error as Error).message}`)
    } finally {
      this.running = false
    }
  }
}
