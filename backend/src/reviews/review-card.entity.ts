import { Column, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm'
import type { State } from 'ts-fsrs'
import { Word } from '../words/word.entity'

/**
 * Where one word stands in spaced repetition: its FSRS memory state and when it is due next.
 * A row of the `review_cards` table, at most one per word. A word that was never reviewed
 * has no row: it is "new".
 *
 * The columns are the fields of a ts-fsrs (v6, FSRS-6 model) card. `elapsed_days` of older
 * ts-fsrs versions is not stored: ts-fsrs v6 works it out from `last_review`. ts-fsrs's
 * `scheduleStatus` and `cardId` are not stored either; review-scheduler.ts makes them up from
 * `state` and `word_id`.
 *
 * Ownership flows through the word: when words belong to a user, so do their cards.
 * The table itself is created by the migration in `database/migrations/`; keep the two in step.
 */
@Entity('review_cards')
export class ReviewCard {
  /** The word this card is about. Deleting the word deletes its card (ON DELETE CASCADE). */
  @PrimaryColumn({ name: 'word_id', type: 'uuid' })
  @ForeignKey(() => Word, { onDelete: 'CASCADE' })
  wordId: string

  /** When the word should be studied next. The due list reads this column, hence the index. */
  @Index()
  @Column({ type: 'timestamptz' })
  due: Date

  /** FSRS stability: about how many days until the chance to remember falls to 90 %. */
  @Column({ type: 'double precision' })
  stability: number

  /** FSRS difficulty, from 1 (easy) to 10 (hard). */
  @Column({ type: 'double precision' })
  difficulty: number

  /** The interval the scheduler chose at the last review, in days. */
  @Column({ name: 'scheduled_days', type: 'double precision' })
  scheduledDays: number

  /** Which learning (or relearning) step the card is on; 0 outside the steps. */
  @Column({ name: 'learning_step', type: 'smallint' })
  learningStep: number

  /** How many times the word was reviewed. */
  @Column({ type: 'int' })
  reps: number

  /** How many times the word was forgotten after it had been learned. */
  @Column({ type: 'int' })
  lapses: number

  /** ts-fsrs `State`: 0 new, 1 learning, 2 review, 3 relearning. */
  @Column({ type: 'smallint' })
  state: State

  /** When the word was last reviewed; null before its first review. */
  @Column({ name: 'last_review', type: 'timestamptz', nullable: true })
  lastReview: Date | null
}
