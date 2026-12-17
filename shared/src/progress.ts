import type { ReviewStateName } from './review.ts'

/**
 * The daily goal, the streak and the statistics, as the progress API sends them. Days are
 * calendar days written "YYYY-MM-DD", in the time zone the browser sent (`?tz=`), or the
 * server's own when it sent none.
 */

/** A calendar day as "YYYY-MM-DD", so days compare as text and serve as map keys. */
export type DayKey = string

/**
 * The daily goals the API accepts (whole numbers), and the one a new account starts with. The
 * goal is a number of different words reviewed in a day.
 */
export const GOAL_LIMITS = { min: 1, max: 200, default: 10 }

/** How many different words were reviewed on one day. */
export interface DayCount {
  date: DayKey
  reviewed: number
}

/** GET /api/progress, and the answer to PUT /api/progress/goal. */
export interface Progress {
  /** How many different words a day the learner wants to review. */
  goal: number
  /** Different words reviewed today (two answers about one word count once). */
  reviewedToday: number
  /** True once today's words have reached the goal. */
  todayDone: boolean
  /** Days in a row that reached the goal. Today not done yet does not break it. */
  streak: number
  /** The longest such run ever. */
  bestStreak: number
  /** The last 7 days, oldest first, today last. */
  days: DayCount[]
}

/** One day of the statistics calendar. */
export interface StatsDay extends DayCount {
  /** Every answer that day, several per word included. */
  answers: number
}

/** How many answers there were and how many were right. */
export interface AnswerCount {
  answers: number
  correct: number
}

/** How many words were added in the week starting on `weekStart` (a Monday). */
export interface WeekCount {
  weekStart: DayKey
  added: number
}

/** One of the words that gave the most trouble. */
export interface HardWord {
  id: string
  term: string
  meaning: string
  /** Times it was forgotten after it had been learned. */
  lapses: number
  answers: number
  correct: number
}

/** GET /api/progress/stats: everything the statistics page shows. */
export interface ProgressStats {
  totals: {
    words: number
    topics: number
    /** Every answer ever given. */
    answers: number
  }
  /**
   * The last 12 weeks, Monday to Sunday, oldest first: from the Monday 11 weeks before this
   * week's Monday up to today (so 78 to 84 days; the rest of this week is not there yet).
   */
  days: StatsDay[]
  accuracy: {
    overall: AnswerCount
    /** The last 30 days, today included. */
    last30Days: AnswerCount
  }
  /** Words by where they stand in spaced repetition; a word never reviewed is "new". */
  mastery: Record<ReviewStateName, number>
  /** Words added per week for the last 12 weeks, oldest first, this week last. */
  wordsAdded: WeekCount[]
  /** Up to 5 words that gave the most trouble (lapses, then wrong answers), hardest first. */
  hardest: HardWord[]
}
