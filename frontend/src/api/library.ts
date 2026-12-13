import type { LibraryCopyReport, LibraryListing, LibraryTopicWithWords } from '../types/library.ts'
import type { Word } from '../types/word.ts'
import { json, request } from './http.ts'

const url = (id: string) => `/api/library/${encodeURIComponent(id)}`

/**
 * The library API: the topics that were shared, for anyone to read, and copying them into
 * the reader's own notebook (signed in only: those reject with status 401 otherwise).
 * Every function rejects with an `ApiError`. A topic is shared from its own page
 * (`topicsApi.share`).
 */
export const libraryApi = {
  /** Every shared topic, the most recently shared first. */
  list: () => request<LibraryListing[]>('/api/library'),
  /** One shared topic with its words. Rejects with status 404 when it is not in the library. */
  get: (id: string) => request<LibraryTopicWithWords>(url(id)),
  /**
   * Copies the shared topic into a new topic of the reader's, with the words they do not have
   * yet. Rejects with status 404 when it is not in the library.
   */
  copyTopic: (id: string) => request<LibraryCopyReport>(`${url(id)}/copy`, { method: 'POST' }),
  /**
   * Copies one word of the shared topic into the reader's topic `topicId` (null: no topic) and
   * answers with the new word. Rejects with status 409 when the reader already has the term.
   */
  copyWord: (id: string, wordId: string, topicId: string | null) =>
    request<Word>(`${url(id)}/words/${encodeURIComponent(wordId)}/copy`, json('POST', { topicId })),
}
