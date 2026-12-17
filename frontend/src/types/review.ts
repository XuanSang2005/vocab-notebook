/**
 * Spaced repetition (FSRS), as the reviews API sends it. The server keeps one card per word
 * and decides when each word comes back; the review page only reports how each answer went.
 * The API's types and limits are shared with the server in @inkling/shared
 * (shared/src/review.ts); this file keeps the old import path and adds how times are shown.
 */
export {
  type DueItem,
  type MissedWord,
  type QuizAnswer,
  REVIEW_LIMITS,
  type ReviewResult,
  type ReviewStateName,
  type ReviewStatus,
  type ReviewSummary,
} from '@inkling/shared'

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
