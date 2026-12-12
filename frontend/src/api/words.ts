import type { ImportResult, Word, WordImport, WordInput } from '../types/word.ts'
import { json, request } from './http.ts'

export { ApiError } from './http.ts'

const url = (id = '') => `/api/words${id && `/${encodeURIComponent(id)}`}`

/** The words API. Every function rejects with an `ApiError`. */
export const wordsApi = {
  /** All words, newest first. */
  list: () => request<Word[]>(url()),
  /** One word. Rejects with status 404 when it does not exist. */
  get: (id: string) => request<Word>(url(id)),
  create: (input: WordInput) => request<Word>(url(), json('POST', input)),
  update: (id: string, input: WordInput) => request<Word>(url(id), json('PATCH', input)),
  remove: (id: string) => request<void>(url(id), { method: 'DELETE' }),
  /** Adds many words to one topic, all or none. Terms already in that topic are skipped. */
  import: (input: WordImport) => request<ImportResult>(`${url()}/import`, json('POST', input)),
}
