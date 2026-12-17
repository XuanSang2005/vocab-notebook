import type { DayKey } from '@inkling/shared'

/**
 * Calendar days, for the progress API. A day is written as its date, "2026-03-10" (a
 * `DayKey`), so days can be compared as text, used as map keys and sent as they are.
 *
 * Which day a moment falls on depends on the time zone: 23:30 in Hanoi is still the day
 * before in Paris. The browser sends its own IANA time zone (`?tz=Asia/Ho_Chi_Minh`), so "today"
 * and "the last 7 days" are the learner's own days. When it sends none, the server's local
 * time zone is used, like GET /api/reviews/summary does.
 */

/** A calendar day as "YYYY-MM-DD" (shared with the frontend, shared/src/progress.ts). */
export type { DayKey }

const DAY_MS = 24 * 60 * 60 * 1000

/** "2026-03-10" for year 2026, month 3, day 10. */
function keyOf(year: number, month: number, day: number): DayKey {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * A function that tells which day a moment falls on in `timeZone` (an IANA name such as
 * "Europe/Paris", already checked by the DTO), or in the server's own time zone when it is
 * left out. One formatter is made per call, so call this once per request, not per moment.
 */
export function dayKeyIn(timeZone: string | undefined): (time: Date) => DayKey {
  if (timeZone === undefined) {
    return (time) => keyOf(time.getFullYear(), time.getMonth() + 1, time.getDate())
  }
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  })
  return (time) => {
    const parts = format.formatToParts(time)
    const part = (type: 'year' | 'month' | 'day') =>
      Number(parts.find((candidate) => candidate.type === type)?.value)
    return keyOf(part('year'), part('month'), part('day'))
  }
}

/** Midnight UTC of `day`: only for counting days, never shown. */
function utcMidnight(day: DayKey): number {
  const [year, month, date] = day.split('-').map(Number)
  return Date.UTC(year, month - 1, date)
}

/** The day `count` days after `day` (before it when `count` is negative). */
export function addDays(day: DayKey, count: number): DayKey {
  const moved = new Date(utcMidnight(day) + count * DAY_MS)
  return keyOf(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate())
}

/** The Monday of the week `day` is in (weeks run Monday to Sunday). */
export function weekStartOf(day: DayKey): DayKey {
  // getUTCDay: 0 is Sunday, 1 Monday … 6 Saturday.
  const weekday = new Date(utcMidnight(day)).getUTCDay()
  return addDays(day, -((weekday + 6) % 7))
}

/** `count` days in a row, oldest first, the last one being `last`. */
export function daysEndingAt(last: DayKey, count: number): DayKey[] {
  return Array.from({ length: count }, (_, index) => addDays(last, index - count + 1))
}

/** Every day from `first` to `last`, both included, oldest first. Empty when `first` is later. */
export function daysBetween(first: DayKey, last: DayKey): DayKey[] {
  const count = Math.round((utcMidnight(last) - utcMidnight(first)) / DAY_MS) + 1
  return count > 0 ? daysEndingAt(last, count) : []
}
