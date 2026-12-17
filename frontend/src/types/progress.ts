/**
 * The daily goal, the streak and the statistics, as the progress API sends them. Days are
 * calendar days written "YYYY-MM-DD", in the browser's own time zone (the API is told it).
 * The API's types and the goal's limits are shared with the server in @inkling/shared
 * (shared/src/progress.ts); this file keeps the old import path and adds how days are shown.
 */
export {
  type AnswerCount,
  type DayCount,
  GOAL_LIMITS,
  type HardWord,
  type Progress,
  type ProgressStats,
  type StatsDay,
} from '@inkling/shared'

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
