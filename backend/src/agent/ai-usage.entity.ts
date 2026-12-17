import { Column, CreateDateColumn, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm'
import { User } from '../auth/user.entity'
import type { AiFeature } from './ai.rules'

/**
 * The tokens of one AI call, kept to see what each feature costs and to hold each user to
 * their daily number of calls (see ai.service.ts). A row of the `ai_usage` table.
 *
 * One row per call rather than a running total, so a call is one plain INSERT and the table
 * can be summed any way later: per user, per feature, per day, per model.
 *
 * The table itself is created by the migration in `database/migrations/`; keep the two in step.
 */
@Entity('ai_usage')
// "How many calls has this user made today" reads this index on every AI call.
@Index(['userId', 'day'])
export class AiUsage {
  /** A uuid that PostgreSQL makes up when the row is inserted. */
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string

  /** Who the call was for. Deleting the user deletes their usage (ON DELETE CASCADE). */
  @ForeignKey(() => User, { onDelete: 'CASCADE' })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string

  /** Which feature asked, one of AI_FEATURES in ai.rules.ts. */
  @Column({ type: 'varchar', length: 32 })
  feature: AiFeature

  /** The model that answered, as the API named it. */
  @Column({ type: 'varchar', length: 64 })
  model: string

  /**
   * The day of the call in the server's time zone, "YYYY-MM-DD" (the daily limit counts the
   * calls of one such day). PostgreSQL's `date`, which TypeORM reads as that text.
   */
  @Column({ type: 'date' })
  day: string

  /** Input tokens read at the full price: not from the cache, not written to it. */
  @Column({ name: 'input_tokens', type: 'int' })
  inputTokens: number

  @Column({ name: 'output_tokens', type: 'int' })
  outputTokens: number

  /** Input tokens read from the prompt cache, at about a tenth of the price. */
  @Column({ name: 'cache_read_tokens', type: 'int' })
  cacheReadTokens: number

  /** Input tokens written to the prompt cache, at a little more than the full price. */
  @Column({ name: 'cache_write_tokens', type: 'int' })
  cacheWriteTokens: number

  /** When the row was inserted; set by PostgreSQL. */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date
}
