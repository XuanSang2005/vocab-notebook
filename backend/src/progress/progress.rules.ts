import { GOAL_LIMITS } from '@inkling/shared'
import { addDays, type DayKey } from './calendar'

/**
 * The rules of the daily goal, the streak and the statistics that need no database.
 *
 * - The daily goal is a number of different words reviewed in a day (not answers: two
 *   questions about one word in a session count once), as `reviewedToday` in
 *   GET /api/reviews/summary.
 * - A day "counts" when the words reviewed that day reach the goal. The goal used is the
 *   current one, for every day: raising the goal can shorten the streak shown, lowering it can
 *   lengthen it. The goal of the past is not kept, so the streak never needs a history table.
 * - The streak is the number of days in a row that count, up to today. Today not done yet
 *   does not break it: then it is counted up to yesterday, so a learner who studies in the
 *   evening still sees their streak in the morning.
 */

export const PROGRESS_LIMITS = {
  /** The goal of a new account, and the smallest and largest goal allowed (GOAL_LIMITS). */
  goalDefault: GOAL_LIMITS.default,
  goalMin: GOAL_LIMITS.min,
  goalMax: GOAL_LIMITS.max,
  /** GET /api/progress: how many days the small chart of the week shows (today included). */
  recentDays: 7,
  /** GET /api/progress/stats: how many weeks the calendar and the "words added" chart show. */
  statsWeeks: 12,
  /** The "last 30 days" of the recent accuracy, today included. */
  recentAccuracyDays: 30,
  /** How many of the hardest words are listed. */
  hardestCount: 5,
  /** A time zone name longer than this is not a real one (the longest IANA names are ~30). */
  timeZoneMax: 64,
}

export const PROGRESS_MESSAGES = {
  goalNotWhole: `The daily goal must be a whole number from ${PROGRESS_LIMITS.goalMin} to ${PROGRESS_LIMITS.goalMax}.`,
  timeZoneUnknown: 'Time zone must be an IANA time zone name, for example Europe/Paris.',
}

/** The current streak and the longest one ever, in days. */
export interface Streaks {
  streak: number
  bestStreak: number
}

/**
 * The streaks, given the days that count (reached the goal) and today.
 *
 * `streak` is the run of days that count ending today, or ending yesterday when today does
 * not count yet. `bestStreak` is the longest run of days that count at any time, so never
 * shorter than `streak`. Days after today are ignored.
 */
export function streaksOf(doneDays: ReadonlySet<DayKey>, today: DayKey): Streaks {
  let streak = 0
  let day = doneDays.has(today) ? today : addDays(today, -1)
  while (doneDays.has(day)) {
    streak++
    day = addDays(day, -1)
  }

  let bestStreak = 0
  let run = 0
  let previous: DayKey | null = null
  for (const done of [...doneDays].filter((key) => key <= today).sort()) {
    run = previous !== null && addDays(previous, 1) === done ? run + 1 : 1
    bestStreak = Math.max(bestStreak, run)
    previous = done
  }

  return { streak, bestStreak: Math.max(bestStreak, streak) }
}

/** How one word has gone in the quizzes, to find the hardest words. */
export interface WordRecord {
  /** How many times the word was forgotten after it had been learned (its card's lapses). */
  lapses: number
  /** How many answers about it there were, and how many of them were right. */
  answers: number
  correct: number
}

/** True when a word has given any trouble at all: a lapse or a wrong answer. */
export function isHard(record: WordRecord): boolean {
  return record.lapses > 0 || record.correct < record.answers
}

/**
 * Sorts the hardest words first: the most lapses first, then the lowest share of right
 * answers, then the most wrong answers. Use with `Array.prototype.sort`; ties stay as given.
 */
export function harderFirst(a: WordRecord, b: WordRecord): number {
  const share = (record: WordRecord) => (record.answers === 0 ? 1 : record.correct / record.answers)
  const wrong = (record: WordRecord) => record.answers - record.correct
  return b.lapses - a.lapses || share(a) - share(b) || wrong(b) - wrong(a)
}
