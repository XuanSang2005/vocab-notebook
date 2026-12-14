import type {
  DueItem,
  MissedWord,
  QuizAnswer,
  ReviewResult,
  ReviewSummary,
} from '../types/review.ts'
import type { MasteryMap } from '../types/mastery.ts'
import { json, request } from './http.ts'

/** `?topic=…&limit=…`, leaving out what is not given; empty when nothing is. */
function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) search.set(name, String(value))
  }
  const text = search.toString()
  return text && `?${text}`
}

/** The reviews (spaced repetition) API. Every function rejects with an `ApiError`. */
export const reviewsApi = {
  /**
   * The words to study now: due ones first (most overdue first), then never-reviewed ones
   * (oldest first). `topic` is a topic's id; left out, every word counts. `limit` is 1 to 100
   * (the server's default is 20).
   */
  due: ({ topic, limit }: { topic?: string; limit?: number } = {}) =>
    request<DueItem[]>(`/api/reviews/due${query({ topic, limit })}`),

  /** Counts for one topic, or for every word when `topic` is left out. */
  summary: (topic?: string) => request<ReviewSummary>(`/api/reviews/summary${query({ topic })}`),

  /**
   * How well each word is known (new, learning, familiar, mastered), keyed by the word's id.
   * `topic` is a topic's id, or `unsorted` for the words without a topic; left out, every word.
   */
  mastery: (topic?: string) => request<MasteryMap>(`/api/reviews/mastery${query({ topic })}`),

  /**
   * The words answered wrongly in the last `days` days (1 to 90; the server's default is 7),
   * the most missed first. `topic` is a topic's id, or `unsorted`; left out, every word.
   */
  missed: ({ days, topic }: { days?: number; topic?: string } = {}) =>
    request<MissedWord[]>(`/api/reviews/missed${query({ days, topic })}`),

  /**
   * Saves answers (1 to 200) and answers with when each word comes back. Rejects with status
   * 404 when one of the words was deleted; then nothing is saved.
   *
   * Sent with `keepalive`, so a request still goes through when the page is closed or
   * reloaded while it is on its way.
   */
  record: (answers: QuizAnswer[]) =>
    request<ReviewResult[]>('/api/reviews', { ...json('POST', { answers }), keepalive: true }),
}
