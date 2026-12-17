import type { SignInMethod } from '@inkling/shared'
import { Column, CreateDateColumn, Entity, PrimaryColumn, Unique } from 'typeorm'

/**
 * Someone who has signed in with Google or Facebook, or made an account with an email and a
 * password. A row of the `users` table. Their words and topics point here (`user_id`).
 *
 * A person is recognised by `provider` + `providerId`: the id Google or Facebook gives them,
 * or for an email account the email itself (trimmed, lower case). The same person signing in
 * with Google and with Facebook is two users.
 *
 * The table itself is created by the migration in `database/migrations/`; keep the two in step.
 */
@Entity('users')
@Unique(['provider', 'providerId'])
export class User {
  /** A uuid that PostgreSQL makes up when the row is inserted. */
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string

  @Column({ type: 'varchar', length: 10 })
  provider: SignInMethod

  /**
   * The id the provider gives this person; it never changes, the name and email can.
   * For an email account, the email in lower case.
   */
  @Column({ name: 'provider_id', type: 'varchar', length: 254 })
  providerId: string

  /** The name as the provider has it, refreshed at every sign-in. */
  @Column({ type: 'varchar', length: 120 })
  name: string

  /** Null when the provider shares none: a Facebook account can be made with a phone number. */
  @Column({ type: 'varchar', length: 254, nullable: true })
  email: string | null

  /** The address of the profile picture, or null. Facebook's stop working after a while. */
  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null

  /**
   * For an email account, the scrypt hash of the password (see password.ts), never the
   * password itself. Null for Google and Facebook, which check the person themselves.
   * Never sent to the browser.
   */
  @Column({ name: 'password_hash', type: 'text', nullable: true })
  passwordHash: string | null

  /**
   * How many different words the person wants to review a day (1 to 200, checked by the
   * API). New accounts start at 10. See progress/progress.rules.ts.
   */
  @Column({ name: 'daily_goal', type: 'smallint', default: 10 })
  dailyGoal: number

  /** When the person first signed in; set by PostgreSQL. */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date
}
