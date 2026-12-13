import type { ReviewStateName } from '../reviews/reviews.rules'
import type { DayKey } from './calendar'

/**
 * The JSON the progress API answers with. Days are calendar days written "YYYY-MM-DD", in
 * the time zone the browser sent (`?tz=`), or the server's own when it sent none.
 */

/** How many different words were reviewed on one day. */
export interface DayCount {
  date: DayKey
  reviewed: number
}

/** GET /api/progress (and PUT /api/progress/goal): the daily goal and the streak. */
export interface Progress {
  /** How many different words a day the learner wants to review. */
  goal: number
  /** Different words reviewed today (not the number of answers). */
  reviewedToday: number
  /** True once `reviewedToday` has reached `goal`. */
  todayDone: boolean
  /** Days in a row that reached the goal, up to today (or up to yesterday, while today is not done). */
  streak: number
  /** The longest such run ever. */
  bestStreak: number
  /** The last 7 days, oldest first, today last. */
  days: DayCount[]
}

/** One day of the calendar on the statistics page. */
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

/** One of the hardest words, with what makes it hard. */
export interface HardWord {
  id: string
  term: string
  meaning: string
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
