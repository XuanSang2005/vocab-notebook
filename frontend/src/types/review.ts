import type { Word } from './word.ts'

/**
 * Spaced repetition (FSRS), as the reviews API sends it. The server keeps one card per word
 * and decides when each word comes back; the review page only reports how each answer went.
 */

/** Where a word stands: never reviewed, being learned, learned, or forgotten and relearned. */
export type ReviewStateName = 'new' | 'learning' | 'review' | 'relearning'

/** A word's place in spaced repetition, as GET /api/reviews/due sends it. */
export interface ReviewStatus {
  /** ISO 8601. Null for a word never reviewed ("new"). */
  due: string | null
  state: ReviewStateName
  /** How many times it was reviewed, and forgotten after it had been learned. */
  reps: number
  lapses: number
}

/** One entry of GET /api/reviews/due. */
export interface DueItem {
  word: Word
  review: ReviewStatus
}

/** GET /api/reviews/summary. "Today" is the server's calendar day. */
export interface ReviewSummary {
  /** Words due now. */
  dueNow: number
  /** Words due before the end of today, the ones due now included. */
  dueToday: number
  /** Words never reviewed. */
  newCount: number
  /** Different words reviewed today. */
  reviewedToday: number
  /** ISO 8601: the earliest due time still ahead. Null when no reviewed word is waiting. */
  nextDueAt: string | null
}

/** One answer of the quiz, as POST /api/reviews takes it. */
export interface QuizAnswer {
  wordId: string
  /** The question kind, for example "choose-meaning" or "listen-type". */
  kind: string
  correct: boolean
  /**
   * True when a right typed answer had a small spelling slip: the server then rates it at most
   * Hard. Left out (or false) for an exact answer; servers before it reject the field.
   */
  typo?: boolean
  /** Milliseconds from the question appearing to the answer. The server grades speed with it. */
  ms?: number | null
  /** ISO 8601: when the answer was given. */
  answeredAt?: string | null
  /**
   * For a wrong answer to a question whose options are the learner's own words: the id of the
   * word picked instead. The server finds the pairs of words the learner mixes up with it.
   * Left out otherwise; servers before it reject the field.
   */
  chosenWordId?: string
}

/** One entry of GET /api/reviews/missed: a word answered wrongly in the period. */
export interface MissedWord {
  word: Word
  review: ReviewStatus
  /** How many wrong answers it had in the period, retries in the same review included. */
  misses: number
  /** ISO 8601: when the latest of them was given. */
  lastMissedAt: string
}

/** One entry of the answer to POST /api/reviews: when the word comes back. */
export interface ReviewResult {
  wordId: string
  /** ISO 8601. */
  due: string
  state: ReviewStateName
}

/** Limits the reviews API enforces. */
export const REVIEW_LIMITS = {
  /** GET /api/reviews/due: words when `limit` is left out, and the most it may ask. */
  dueDefault: 20,
  dueMax: 100,
  /** POST /api/reviews: the most answers in one request. */
  answersMax: 200,
  /** An answer time above this (one hour) is refused. */
  msMax: 3_600_000,
  /** GET /api/reviews/missed: days back when `days` is left out, and the most. */
  missedDaysDefault: 7,
  missedDaysMax: 90,
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function plural(count: number, unit: string) {
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

/**
 * How long until `when`, in a few words: "in 10 min", "in 3 hours", "in 4 days", "now".
 * Rounded to the nearest unit; never "in 0 min".
 */
export function timeUntil(when: string | Date, now: number = Date.now()): string {
  const ms = new Date(when).getTime() - now
  if (!Number.isFinite(ms) || ms <= 0) return 'now'
  if (ms < MINUTE) return 'in under a minute'
  if (ms < HOUR) return `in ${Math.max(1, Math.round(ms / MINUTE))} min`
  if (ms < DAY) return `in ${plural(Math.max(1, Math.round(ms / HOUR)), 'hour')}`
  const days = Math.round(ms / DAY)
  if (days < 31) return `in ${plural(days, 'day')}`
  if (days < 365) return `in ${plural(Math.round(days / 30), 'month')}`
  return `in ${plural(Math.round(days / 365), 'year')}`
}

/**
 * How long ago `when` was, in a few words: "just now", "10 min ago", "3 hours ago",
 * "yesterday", "4 days ago". Rounded down, so a day only counts once it is over.
 */
export function timeAgo(when: string | Date, now: number = Date.now()): string {
  const ms = now - new Date(when).getTime()
  if (!Number.isFinite(ms) || ms < MINUTE) return 'just now'
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min ago`
  if (ms < DAY) return `${plural(Math.floor(ms / HOUR), 'hour')} ago`
  const days = Math.floor(ms / DAY)
  return days === 1 ? 'yesterday' : `${days} days ago`
}
