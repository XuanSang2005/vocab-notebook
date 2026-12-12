/** A failed API call. `status` is the HTTP status; 0 means the server could not be reached. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Who wants to hear that the server said "sign in first" (401). See `onSignedOut`. */
const signedOutListeners = new Set<() => void>()

/**
 * Calls `listener` whenever an API call answers 401: the sign-in has expired or was never
 * there. The sign-in routes themselves (/api/auth/…) do not count: a wrong password is a 401
 * too, and the sign-in page shows it. Returns the undo.
 */
export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener)
  return () => signedOutListeners.delete(listener)
}

/**
 * Calls the backend and returns the JSON it answers with (nothing for a 204).
 * `url` starts with /api. Rejects with an `ApiError` whose message can be shown to the user.
 * A 401 also tells the `onSignedOut` listeners, which send the person to the sign-in page.
 */
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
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

  if (response.status === 401 && !url.startsWith('/api/auth/')) {
    for (const listener of signedOutListeners) listener()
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

/** Turns a value into a JSON request body for POST, PATCH and PUT. */
export const json = (method: 'POST' | 'PATCH' | 'PUT', body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
})
