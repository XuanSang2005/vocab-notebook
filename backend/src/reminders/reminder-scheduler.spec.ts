import { Logger } from '@nestjs/common'
import type { DataSource } from 'typeorm'
import { FakeAdvisoryLocks } from '../testing/fake-advisory-locks'
import type { PushSender } from './push-sender'
import { REMINDER_LOCK_KEY, ReminderScheduler } from './reminder-scheduler'
import { REMINDER_SETTINGS } from './reminders.rules'
import type { RemindersService } from './reminders.service'

describe('ReminderScheduler', () => {
  let sendDueReminders: ReturnType<typeof vi.fn>
  /** The database's advisory locks, shared by every copy of the backend in a spec. */
  let locks: FakeAdvisoryLocks

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {})
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => {})
    sendDueReminders = vi.fn(async () => {})
    locks = new FakeAdvisoryLocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  /** One copy of the backend's job. */
  function scheduler(publicKey: string | null = 'BKey') {
    return new ReminderScheduler(
      { sendDueReminders } as unknown as RemindersService,
      { publicKey } as PushSender,
      locks as unknown as DataSource,
    )
  }

  /** A run of sendDueReminders that goes on until `finish` is called. */
  function slowRun() {
    let finish = () => {}
    sendDueReminders.mockImplementationOnce(() => new Promise<void>((done) => (finish = done)))
    return () => finish()
  }

  it('sends the reminders every few minutes once the keys are set, until shutdown', async () => {
    const job = scheduler()
    job.onApplicationBootstrap()
    expect(sendDueReminders).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(REMINDER_SETTINGS.checkEveryMinutes * 60_000)
    expect(sendDueReminders).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(REMINDER_SETTINGS.checkEveryMinutes * 60_000)
    expect(sendDueReminders).toHaveBeenCalledTimes(2)

    await job.beforeApplicationShutdown()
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
    const job = scheduler()
    const finish = slowRun()

    const first = job.run()
    await vi.waitFor(() => expect(sendDueReminders).toHaveBeenCalledTimes(1))
    await job.run()
    expect(sendDueReminders).toHaveBeenCalledTimes(1)

    finish()
    await first
    sendDueReminders.mockRejectedValueOnce(new Error('database is down'))
    await job.run()
    await job.run()
    expect(sendDueReminders).toHaveBeenCalledTimes(3)
  })

  describe('with several copies of the backend', () => {
    it('sends nothing when another copy holds the lock', async () => {
      const other = locks.createQueryRunner()
      await other.connect()
      await other.query('SELECT pg_try_advisory_lock($1) AS locked', [REMINDER_LOCK_KEY])

      await scheduler().run()
      expect(sendDueReminders).not.toHaveBeenCalled()
      // The connection it tried on went back to the pool.
      expect(locks.runners.at(-1)!.isReleased).toBe(true)
    })

    it('lets only one copy send while a run is going, and the next turn is anyone’s', async () => {
      const finish = slowRun()
      const first = scheduler()
      const second = scheduler()

      const going = first.run()
      await vi.waitFor(() => expect(sendDueReminders).toHaveBeenCalledTimes(1))
      await second.run()
      expect(sendDueReminders).toHaveBeenCalledTimes(1)

      finish()
      await going
      await second.run()
      expect(sendDueReminders).toHaveBeenCalledTimes(2)
    })

    it('gives the lock back after a run, on the connection it took it on', async () => {
      await scheduler().run()

      expect(sendDueReminders).toHaveBeenCalledTimes(1)
      expect(locks.held.size).toBe(0)
      expect(locks.runners).toHaveLength(1)
      expect(locks.runners[0].isReleased).toBe(true)
    })

    it('gives the lock back when the run throws', async () => {
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
      sendDueReminders.mockRejectedValueOnce(new Error('database is down'))

      await scheduler().run()

      expect(error).toHaveBeenCalledWith('Sending reminders failed: database is down')
      expect(locks.held.size).toBe(0)
      expect(locks.runners[0].isReleased).toBe(true)
    })
  })

  describe('shutting down', () => {
    it('asks a run in progress to stop, waits for it, then gives the lock back', async () => {
      const finish = slowRun()
      const job = scheduler()
      void job.run()
      await vi.waitFor(() => expect(sendDueReminders).toHaveBeenCalledTimes(1))
      const stop: AbortSignal = sendDueReminders.mock.calls[0][0]
      expect(stop.aborted).toBe(false)

      let shutDown = false
      const shutdown = job.beforeApplicationShutdown().then(() => (shutDown = true))
      await vi.advanceTimersByTimeAsync(0)
      expect(stop.aborted).toBe(true)
      expect(shutDown).toBe(false)

      finish()
      await shutdown
      expect(locks.held.size).toBe(0)
    })

    it('starts no run once the server is shutting down', async () => {
      const job = scheduler()
      await job.beforeApplicationShutdown()
      await job.run()
      expect(sendDueReminders).not.toHaveBeenCalled()
    })
  })
})
