/**
 * PostgreSQL's session-level advisory locks, for the specs of code that takes one
 * (ReminderScheduler). Give it as the DataSource: it has only `createQueryRunner`, and each
 * query runner is one connection with its own session. Kept apart from fake-database.ts,
 * since only the reminders specs need it.
 *
 * Like PostgreSQL: a key is held by at most one session; `pg_try_advisory_lock` answers false
 * at once when another session holds it; only the session that holds a lock can unlock it;
 * and a lock outlives `release()`, which hands the connection back to the pool without ending
 * its session, so code that forgets to unlock keeps the lock.
 */
export class FakeAdvisoryLocks {
  /** Who holds each key: the number of the session (query runner) that took it. */
  readonly held = new Map<number, number>()
  /** The query runners handed out, in order: a spec can check each was released. */
  readonly runners: FakeQueryRunner[] = []

  createQueryRunner(): FakeQueryRunner {
    const runner = new FakeQueryRunner(this, this.runners.length + 1)
    this.runners.push(runner)
    return runner
  }
}

/** One connection of FakeAdvisoryLocks. It knows only the two lock statements. */
export class FakeQueryRunner {
  isReleased = false
  private connected = false

  constructor(
    private readonly locks: FakeAdvisoryLocks,
    readonly session: number,
  ) {}

  async connect(): Promise<void> {
    this.connected = true
  }

  async query(sql: string, parameters: unknown[] = []): Promise<Array<Record<string, boolean>>> {
    if (!this.connected || this.isReleased) throw new Error('The query runner is not connected.')
    const key = Number(parameters[0])
    if (/\bpg_try_advisory_lock\(\$1\) AS locked\b/.test(sql)) {
      const holder = this.locks.held.get(key)
      if (holder !== undefined && holder !== this.session) return [{ locked: false }]
      this.locks.held.set(key, this.session)
      return [{ locked: true }]
    }
    if (/\bpg_advisory_unlock\(\$1\) AS unlocked\b/.test(sql)) {
      if (this.locks.held.get(key) !== this.session) return [{ unlocked: false }]
      this.locks.held.delete(key)
      return [{ unlocked: true }]
    }
    throw new Error(`The fake advisory locks do not know this statement: ${sql}`)
  }

  async release(): Promise<void> {
    this.isReleased = true
  }
}
