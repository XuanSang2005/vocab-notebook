import type { LibraryListing, LibraryTopicWithWords } from '../types/library.ts'
import { request } from './http.ts'

/**
 * The library API: the topics that were shared, for anyone to read. Every function rejects
 * with an `ApiError`. A topic is shared from its own page (`topicsApi.share`).
 */
export const libraryApi = {
  /** Every shared topic, the most recently shared first. */
  list: () => request<LibraryListing[]>('/api/library'),
  /** One shared topic with its words. Rejects with status 404 when it is not in the library. */
  get: (id: string) => request<LibraryTopicWithWords>(`/api/library/${encodeURIComponent(id)}`),
}
