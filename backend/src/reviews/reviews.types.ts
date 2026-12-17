import type * as Api from '@inkling/shared'
import type { WithDates } from '@inkling/shared'
import type { Word } from '../words/word.entity'

/**
 * The JSON the reviews API answers with, as the server builds it. The JSON itself is described
 * once, in @inkling/shared (shared/src/review.ts and mastery.ts), which the frontend reads
 * too; these are the same types with real `Date`s where the JSON has ISO 8601 strings, and the
 * `Word` entity (sent as it is) where it has a word.
 */

/** Where a word stands in spaced repetition, as GET /api/reviews/due shows it. */
export type ReviewStatus = WithDates<Api.ReviewStatus, 'due'>

/** One entry of GET /api/reviews/due: the word exactly as GET /api/words sends it, and its status. */
export interface DueItem {
  word: Word
  review: ReviewStatus
}

/** GET /api/reviews/summary. Days are the server's local calendar days. */
export type ReviewSummary = WithDates<Api.ReviewSummary, 'nextDueAt'>

/** One entry of the answer to POST /api/reviews: a word's card after the answers about it. */
export type ReviewResult = WithDates<Api.ReviewResult, 'due'>

/** How well one word is known, as GET /api/reviews/mastery gives it. */
export type WordMastery = WithDates<Api.WordMastery, 'due'>

/** GET /api/reviews/mastery: each word's mastery, keyed by the word's id. */
export type MasteryMap = Record<string, WordMastery>

/**
 * One entry of GET /api/reviews/missed: a word answered wrongly at least once in the period,
 * with where it stands now.
 */
export type MissedWord = WithDates<Omit<Api.MissedWord, 'word' | 'review'>, 'lastMissedAt'> & {
  word: Word
  review: ReviewStatus
}
