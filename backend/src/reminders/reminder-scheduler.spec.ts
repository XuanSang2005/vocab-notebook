import { Logger } from '@nestjs/common'
import type { PushSender } from './push-sender'
import { ReminderScheduler } from './reminder-scheduler'
import { REMINDER_SETTINGS } from './reminders.rules'
import type { RemindersService } from './reminders.service'

describe('ReminderScheduler', () => {
  let sendDueReminders: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {})
    sendDueReminders = vi.fn(async () => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  function scheduler(publicKey: string | null) {
    return new ReminderScheduler(
      { sendDueReminders } as unknown as RemindersService,
      { publicKey } as PushSender,
    )
  }

  it('sends the reminders every few minutes once the keys are set, until shutdown', async () => {
    const job = scheduler('BKey')
    job.onApplicationBootstrap()
    expect(sendDueReminders).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(REMINDER_SETTINGS.checkEveryMinutes * 60_000)
    expect(sendDueReminders).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(REMINDER_SETTINGS.checkEveryMinutes * 60_000)
    expect(sendDueReminders).toHaveBeenCalledTimes(2)

    job.onApplicationShutdown()
    await vi.advanceTimersByTimeAsync(REMINDER_SETTINGS.checkEveryMinutes * 60_000)
    expect(sendDueReminders).toHaveBeenCalledTimes(2)
  })

  it('never starts without the keys', async () => {
    scheduler(null).onApplicationBootstrap()
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000)
    expect(sendDueReminders).not.toHaveBeenCalled()
  })

  it('skips a turn while the last run is still going, and survives a run that fails', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    const job = scheduler('BKey')
    let finish = () => {}
    sendDueReminders.mockImplementationOnce(() => new Promise<void>((done) => (finish = done)))

    void job.run()
    await job.run()
    expect(sendDueReminders).toHaveBeenCalledTimes(1)

    finish()
    await Promise.resolve()
    sendDueReminders.mockRejectedValueOnce(new Error('database is down'))
    await job.run()
    await job.run()
    expect(sendDueReminders).toHaveBeenCalledTimes(3)
  })
})
