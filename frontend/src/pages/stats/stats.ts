import { countLabel } from '../../components/word-list/filters.ts'
import {
  dateOfDay,
  dayName,
  daysLabel,
  type AnswerCount,
  type HardWord,
  type StatsDay,
} from '../../types/progress.ts'
import type { ReviewStateName } from '../../types/review.ts'

/** The share of right answers as a whole percentage, or null when there were no answers. */
export function percentRight({ answers, correct }: AnswerCount): number | null {
  return answers === 0 ? null : Math.round((correct / answers) * 100)
}

/** What gave a word trouble, for the hardest words: "forgotten twice, 3 of 5 wrong". */
export function troubleOf({ lapses, answers, correct }: HardWord): string {
  const missed = answers - correct
  return [
    lapses > 0 && `forgotten ${lapses === 1 ? 'once' : `${lapses} times`}`,
    missed > 0 && `${missed} of ${answers} wrong`,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * How dark a calendar square is, from 0 (nothing reviewed) to 4 (about the busiest day).
 * Relative to the busiest day shown, so a calm learner's calendar is not all pale.
 */
export function heatLevel(reviewed: number, busiest: number): 0 | 1 | 2 | 3 | 4 {
  if (reviewed <= 0 || busiest <= 0) return 0
  return Math.min(4, Math.ceil((reviewed / busiest) * 4)) as 1 | 2 | 3 | 4
}

/** The calendar's days added up: words reviewed, answers, and the busiest day (null if none). */
export function calendarTotals(days: StatsDay[]) {
  const studied = days.filter((day) => day.reviewed > 0)
  return {
    studied: studied.length,
    reviewed: days.reduce((sum, day) => sum + day.reviewed, 0),
    answers: days.reduce((sum, day) => sum + day.answers, 0),
    busiest:
      studied.length === 0
        ? null
        : studied.reduce((best, day) => (day.reviewed > best.reviewed ? day : best)),
  }
}

/** What the calendar shows, in one sentence, for screen readers. */
export function calendarSummary(days: StatsDay[]): string {
  const { studied, busiest } = calendarTotals(days)
  if (busiest === null) return 'No reviews in the last 12 weeks.'
  return (
    `Reviews on ${daysLabel(studied)} of the last ${days.length}. ` +
    `Busiest day: ${dayName(busiest.date)}, ${countLabel(busiest.reviewed)}.`
  )
}

/** The days split into weeks (columns of the calendar), Monday first. */
export function weeksOf<T>(days: T[]): T[][] {
  const weeks: T[][] = []
  for (let start = 0; start < days.length; start += 7) weeks.push(days.slice(start, start + 7))
  return weeks
}

const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short' })
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** "Mar", the month of the day "2026-03-10". */
export function monthName(day: string): string {
  return monthFormat.format(dateOfDay(day))
}

/** "10 Mar", for the day "2026-03-10". */
export function shortDateOf(day: string): string {
  return shortDate.format(dateOfDay(day))
}

/** The states in the order the mastery chart shows them, from just met to learned. */
export const MASTERY_ORDER: ReviewStateName[] = ['new', 'learning', 'relearning', 'review']

/**
 * How the page names each state, what it means (shown on hover), and its colours: `dot` for
 * the legend, `stroke` for the ring.
 */
export const MASTERY: Record<
  ReviewStateName,
  { label: string; hint: string; dot: string; stroke: string }
> = {
  new: { label: 'New', hint: 'Never reviewed', dot: 'bg-azure', stroke: 'stroke-azure' },
  learning: {
    label: 'Learning',
    hint: 'Met in the last few reviews',
    dot: 'bg-honey',
    stroke: 'stroke-honey',
  },
  relearning: {
    label: 'Relearning',
    hint: 'Forgotten, coming back soon',
    dot: 'bg-blush',
    stroke: 'stroke-blush',
  },
  review: {
    label: 'Learned',
    hint: 'Spaced out over days or more',
    dot: 'bg-leaf',
    stroke: 'stroke-leaf',
  },
}
