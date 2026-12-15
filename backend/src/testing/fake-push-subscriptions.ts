import { randomUUID } from 'node:crypto'
import { PushSubscription } from '../reminders/push-subscription.entity'
import type { FakeDatabase } from './fake-database'

/**
 * The fake `push_subscriptions` table, next to a FakeDatabase (whose `users` it points at).
 * It has only the repository methods RemindersService calls. Kept apart from
 * fake-database.ts, since only the reminders specs need it.
 *
 * Like PostgreSQL: the endpoint is unique (an upsert on it updates the row), a row must
 * belong to a user that exists, and rows come back in the order they were inserted.
 */
export class FakePushSubscriptionsRepository {
  rows: PushSubscription[] = []

  constructor(private readonly database: FakeDatabase) {}

  async find(options?: { where?: Partial<PushSubscription> }): Promise<PushSubscription[]> {
    return this.rows.filter((row) => matches(row, options?.where)).map(copy)
  }

  /** INSERT … ON CONFLICT (endpoint) DO UPDATE: the fields given replace the row's. */
  async upsert(
    fields: Pick<PushSubscription, 'userId' | 'endpoint' | 'p256dh' | 'auth'>,
    options: { conflictPaths: Array<keyof PushSubscription> },
  ): Promise<void> {
    if (options.conflictPaths.join() !== 'endpoint') {
      throw new Error('The fake push_subscriptions table only knows a conflict on endpoint.')
    }
    if (!this.database.userRows.some((user) => user.id === fields.userId)) {
      throw new Error('insert on table "push_subscriptions" violates foreign key constraint')
    }
    const existing = this.rows.find((row) => row.endpoint === fields.endpoint)
    if (existing) {
      Object.assign(existing, fields)
      return
    }
    this.rows.push(
      Object.assign(new PushSubscription(), {
        id: randomUUID(),
        createdAt: this.database.nextCreatedAt(),
        lastRemindedAt: null,
        lastRemindedDue: null,
        ...fields,
      }),
    )
  }

  /** Changes `changes` in every row that matches `where`, like an UPDATE statement. */
  async update(where: Partial<PushSubscription>, changes: Partial<PushSubscription>) {
    for (const row of this.rows) if (matches(row, where)) Object.assign(row, changes)
  }

  /** Deletes every row that matches `where`, like a DELETE statement. */
  async delete(where: Partial<PushSubscription>) {
    this.rows = this.rows.filter((row) => !matches(row, where))
  }
}

/** True when every field of `where` equals the row's. An undefined value is refused, as in TypeORM 1. */
function matches(row: PushSubscription, where: Partial<PushSubscription> = {}): boolean {
  return Object.entries(where).every(([field, value]) => {
    if (value === undefined) throw new Error(`Undefined value in property '${field}'.`)
    return row[field as keyof PushSubscription] === value
  })
}

function copy(row: PushSubscription): PushSubscription {
  return Object.assign(new PushSubscription(), row)
}
