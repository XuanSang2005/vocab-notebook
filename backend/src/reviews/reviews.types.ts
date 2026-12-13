import type { Word } from '../words/word.entity'
import type { MasteryLevel } from './mastery'
import type { ReviewStateName } from './reviews.rules'

/**
 * The JSON the reviews API answers with. Dates are sent to the client as ISO 8601 strings.
 */

/** Where a word stands in spaced repetition, as GET /api/reviews/due shows it. */
export interface ReviewStatus {
  /** When the word is due; null for a word that was never reviewed ("new"). */
  due: Date | null
  state: ReviewStateName
  /** How many times it was reviewed, and forgotten after it had been learned. */
  reps: number
  lapses: number
}

/** One entry of GET /api/reviews/due: the word exactly as GET /api/words sends it, and its status. */
export interface DueItem {
  word: Word
  review: ReviewStatus
}

/** GET /api/reviews/summary. Days are the server's local calendar days. */
export interface ReviewSummary {
  /** Words due now (due <= now). */
  dueNow: number
  /** Words due before the end of today, the ones due now included. */
  dueToday: number
  /** Words never reviewed. */
  newCount: number
  /** Different words reviewed since the start of today (not the number of answers). */
  reviewedToday: number
  /** The earliest due time still ahead (due > now); null when no reviewed word is waiting. */
  nextDueAt: Date | null
}

/** One entry of the answer to POST /api/reviews: a word's card after the answers about it. */
export interface ReviewResult {
  wordId: string
  due: Date
  state: ReviewStateName
}

/** How well one word is known, as GET /api/reviews/mastery gives it. */
export interface WordMastery {
  level: MasteryLevel
  /** When the word is due; null for a word that was never reviewed ("new"). */
  due: Date | null
  /** How many times it was forgotten after it had been learned. */
  lapses: number
}

/** GET /api/reviews/mastery: each word's mastery, keyed by the word's id. */
export type MasteryMap = Record<string, WordMastery>

/**
 * One entry of GET /api/reviews/missed: a word answered wrongly at least once in the period,
 * with where it stands now.
 */
export interface MissedWord {
  word: Word
  review: ReviewStatus
  /** How many wrong answers it had in the period (every wrong answer counts, retries included). */
  misses: number
  /** When the latest of them was given. */
  lastMissedAt: Date
}
