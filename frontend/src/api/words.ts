import type { Word, WordInput } from '../types/word.ts'

/** A failed API call. `status` is the HTTP status; 0 means the server could not be reached. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/words${path}`, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }

  if (response.status >= 500) {
    // A server fault says nothing useful to the user ("Internal server error"), so use our own words.
    throw new ApiError(response.status, 'Something went wrong on our side. Please try again.')
  }

  if (!response.ok) {
    // NestJS errors look like { statusCode, message: string | string[], error }.
    const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message
    throw new ApiError(response.status, message || 'Something went wrong. Please try again.')
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** The words API. Every function rejects with an `ApiError`. */
export const wordsApi = {
  /** All words, newest first. */
  list: () => request<Word[]>(''),
  /** One word. Rejects with status 404 when it does not exist. */
  get: (id: string) => request<Word>(`/${encodeURIComponent(id)}`),
  create: (input: WordInput) => request<Word>('', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: WordInput) =>
    request<Word>(`/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
  remove: (id: string) => request<void>(`/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}
