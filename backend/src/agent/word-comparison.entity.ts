import { Column, CreateDateColumn, Entity, ForeignKey, PrimaryColumn, Unique } from 'typeorm'
import { User } from '../auth/user.entity'
import { Word } from '../words/word.entity'

/**
 * Penny's comparison card for two words the learner mixes up, kept so it is written once
 * rather than on every view. A row of the `word_comparisons` table.
 *
 * One row per user and unordered pair: the word with the smaller id is always `first`, so
 * "effect vs affect" and "affect vs effect" are the same row. `source` is a fingerprint of
 * both words' term and meaning when the card was written; once either changes, the card no
 * longer matches and is written again (see compare.rules.ts).
 *
 * The table itself is created by the migration in `database/migrations/`; keep the two in step.
 */
@Entity('word_comparisons')
@Unique(['userId', 'firstWordId', 'secondWordId'])
export class WordComparison {
  /** A uuid that PostgreSQL makes up when the row is inserted. */
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string

  /** Whose card it is. Deleting the user deletes it (ON DELETE CASCADE). */
  @ForeignKey(() => User, { onDelete: 'CASCADE' })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string

  /** The word with the smaller id. Deleting either word deletes the card. */
  @ForeignKey(() => Word, { onDelete: 'CASCADE' })
  @Column({ name: 'first_word_id', type: 'uuid' })
  firstWordId: string

  @ForeignKey(() => Word, { onDelete: 'CASCADE' })
  @Column({ name: 'second_word_id', type: 'uuid' })
  secondWordId: string

  /** A hash of both words' term and meaning as they were when the card was written. */
  @Column({ type: 'varchar', length: 64 })
  source: string

  /** The difference between the two, in Vietnamese. */
  @Column({ type: 'varchar', length: 1000 })
  explanation: string

  /** An English sentence using the first word, and the word as the sentence spells it. */
  @Column({ name: 'first_example', type: 'varchar', length: 500 })
  firstExample: string

  @Column({ name: 'first_answer', type: 'varchar', length: 120 })
  firstAnswer: string

  @Column({ name: 'second_example', type: 'varchar', length: 500 })
  secondExample: string

  @Column({ name: 'second_answer', type: 'varchar', length: 120 })
  secondAnswer: string

  /** When the row was first inserted; set by PostgreSQL. A card written again keeps it. */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date
}
