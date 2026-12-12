import type { ReviewStateName } from './review.ts'

/**
 * The daily goal, the streak and the statistics, as the progress API sends them. Days are
 * calendar days written "YYYY-MM-DD", in the browser's own time zone (the API is told it).
 */

/** How many different words were reviewed on one day. */
export interface DayCount {
  /** "YYYY-MM-DD". */
  date: string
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

/** GET /api/progress/stats. */
export interface ProgressStats {
  totals: { words: number; topics: number; answers: number }
  /** The last 12 weeks, oldest first, starting on a Monday and ending today. */
  days: StatsDay[]
  accuracy: { overall: AnswerCount; last30Days: AnswerCount }
  /** Words by where they stand in spaced repetition; a word never reviewed is "new". */
  mastery: Record<ReviewStateName, number>
  /** Words added per week (each starting on a Monday), oldest first, this week last. */
  wordsAdded: Array<{ weekStart: string; added: number }>
  /** Up to 5 words, hardest first. */
  hardest: HardWord[]
}

/** The goals the API accepts (whole numbers), and the one a new account starts with. */
export const GOAL_LIMITS = { min: 1, max: 200, default: 10 }

/** "1 day", "4 days". */
export function daysLabel(count: number): string {
  return `${count} ${count === 1 ? 'day' : 'days'}`
}

/** The day "2026-03-10" as a local date (midnight), for showing it. */
export function dateOfDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

/** The day "2026-03-10" in a few words: "Tue 10 Mar". */
export function dayName(day: string): string {
  return dayFormat.format(dateOfDay(day))
}
