import { Column, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm'
import type { State } from 'ts-fsrs'
import { Word } from '../words/word.entity'
import type { ReviewRating } from './reviews.rules'

/**
 * One quiz answer about one word, kept as history. A row of the `review_logs` table.
 *
 * It holds what is needed to replay or re-train FSRS later: the rating, the question and how
 * it went, the card as it was before (state, due) and the memory state after.
 *
 * The table itself is created by the migration in `database/migrations/`; keep the two in step.
 */
@Entity('review_logs')
// "The answers about this word, in order" and "answers since this morning" read this index.
@Index(['wordId', 'reviewedAt'])
export class ReviewLog {
  /** A uuid that PostgreSQL makes up when the row is inserted. */
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string

  /** Deleting the word deletes its history (ON DELETE CASCADE). */
  @ForeignKey(() => Word, { onDelete: 'CASCADE' })
  @Column({ name: 'word_id', type: 'uuid' })
  wordId: string

  /** The ts-fsrs Rating the answer was given: 1 Again, 2 Hard, 3 Good, 4 Easy. */
  @Column({ type: 'smallint' })
  rating: ReviewRating

  /** The question kind, for example "choose-meaning" (see reviews.rules.ts). */
  @Column({ type: 'varchar', length: 30 })
  kind: string

  @Column({ type: 'boolean' })
  correct: boolean

  /**
   * For a wrong answer to a question whose options are the learner's own words (pick the term,
   * pick the meaning, true or false): the word they took for this one. Null for every other
   * answer, and for answers from before it was kept. It is how GET /api/reviews/confusions
   * finds the pairs of words the learner mixes up. Deleting that word sets it back to null.
   */
  @ForeignKey(() => Word, { onDelete: 'SET NULL' })
  @Column({ name: 'chosen_word_id', type: 'uuid', nullable: true })
  chosenWordId: string | null

  /** How long the learner took, in milliseconds; null when the quiz did not say. */
  @Column({ type: 'int', nullable: true })
  ms: number | null

  /** The card's ts-fsrs State before this answer (0 for a word reviewed the first time). */
  @Column({ name: 'state_before', type: 'smallint' })
  stateBefore: State

  /** When the card was due before this answer; null for a word reviewed the first time. */
  @Column({ name: 'due_before', type: 'timestamptz', nullable: true })
  dueBefore: Date | null

  @Column({ name: 'stability_after', type: 'double precision' })
  stabilityAfter: number

  @Column({ name: 'difficulty_after', type: 'double precision' })
  difficultyAfter: number

  /**
   * When the answer was given: the answer's `answeredAt` when the quiz sent one, otherwise
   * when the server received it. PostgreSQL fills in now() when an insert leaves it out.
   */
  @Column({ name: 'reviewed_at', type: 'timestamptz', default: () => 'now()' })
  reviewedAt: Date
}
