import { Column, CreateDateColumn, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm'
import { User } from '../auth/user.entity'

/**
 * One browser (or installed app) that has asked for review reminders: where to send a push
 * message and the keys to encrypt it with, as the browser's PushManager gave them. A row of
 * the `push_subscriptions` table. A person with the app on a phone and a laptop has two.
 *
 * The reminder history is kept here too (`lastRemindedAt`, `lastRemindedDue`), on every row
 * of the person, so the reminders need no column in the `users` table: the person's last
 * reminder is the latest of their rows.
 *
 * The table itself is created by the migration in `database/migrations/`; keep the two in step.
 */
@Entity('push_subscriptions')
export class PushSubscription {
  /** A uuid that PostgreSQL makes up when the row is inserted. */
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string

  /** Whose reminders these are. Deleting the user deletes them (ON DELETE CASCADE). */
  @Index()
  @ForeignKey(() => User, { onDelete: 'CASCADE' })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string

  /**
   * The push service's address for this browser (Google's, Mozilla's, Apple's…). It names
   * the browser, so it is unique: subscribing again from the same browser updates the row.
   */
  @Index({ unique: true })
  @Column({ type: 'text' })
  endpoint: string

  /** The browser's public key for encrypting messages (base64url), from the subscription. */
  @Column({ type: 'varchar', length: 200 })
  p256dh: string

  /** The browser's authentication secret (base64url), from the subscription. */
  @Column({ type: 'varchar', length: 100 })
  auth: string

  /** When the browser subscribed; set by PostgreSQL. */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date

  /** When the person was last sent a reminder (on any of their devices); null when never. */
  @Column({ name: 'last_reminded_at', type: 'timestamptz', nullable: true })
  lastRemindedAt: Date | null

  /** How many words were due when that reminder was sent; null when never reminded. */
  @Column({ name: 'last_reminded_due', type: 'int', nullable: true })
  lastRemindedDue: number | null
}
