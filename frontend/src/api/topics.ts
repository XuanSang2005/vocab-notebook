import type { Topic, TopicInput, TopicSharing } from '../types/topic.ts'
import { json, request } from './http.ts'

const url = (id = '') => `/api/topics${id && `/${encodeURIComponent(id)}`}`

/** The topics API. Every function rejects with an `ApiError`. */
export const topicsApi = {
  /** All topics, A to Z, each with how many words it holds. */
  list: () => request<Topic[]>(url()),
  /** Rejects with status 409 when another topic already has the name. */
  create: (input: TopicInput) => request<Topic>(url(), json('POST', input)),
  update: (id: string, input: TopicInput) => request<Topic>(url(id), json('PATCH', input)),
  /** Deletes the topic only. Its words stay in the notebook, without a topic. */
  remove: (id: string) => request<void>(url(id), { method: 'DELETE' }),
  /**
   * Puts the topic in the library, where anyone can read it, or changes its details there.
   * Rejects with status 400 when the topic has no words.
   */
  share: (id: string, input: TopicSharing) =>
    request<Topic>(`${url(id)}/publication`, json('PUT', input)),
  /** Takes the topic out of the library. The topic and its words stay in the notebook. */
  unshare: (id: string) => request<Topic>(`${url(id)}/publication`, { method: 'DELETE' }),
}
