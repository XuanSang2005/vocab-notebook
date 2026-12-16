import type { ConfusablePair, WordComparison } from '../types/confusion.ts'
import { json, request } from './http.ts'

/**
 * The words the learner mixes up, and Penny's card telling two of them apart. Kept apart
 * from agent.ts: the tests switch the helper off there, and these are needed by a page.
 * Every function rejects with an `ApiError`.
 */
export const confusionsApi = {
  /**
   * The pairs of words mixed up at least twice in the last `days` days (the server's default
   * is 30), the most mixed up first.
   */
  list: (days?: number) =>
    request<ConfusablePair[]>(`/api/reviews/confusions${days ? `?days=${days}` : ''}`),

  /**
   * Penny's comparison card for two words, in the order given. Written the first time (which
   * takes a few seconds) and kept by the server after that.
   */
  compare: (wordIds: [string, string]) =>
    request<WordComparison>('/api/agent/compare-words', json('POST', { wordIds })),
}
