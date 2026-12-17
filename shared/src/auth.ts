/** Signing in: the providers, the limits of an account, and where to go after a sign-in. */

/** The services a person can sign in with. The name is part of the URL: /api/auth/google. */
export const AUTH_PROVIDERS = ['google', 'facebook'] as const

export type AuthProvider = (typeof AUTH_PROVIDERS)[number]

/** True when `name` is one of the providers. Narrows a URL segment to `AuthProvider`. */
export function isAuthProvider(name: string): name is AuthProvider {
  return (AUTH_PROVIDERS as readonly string[]).includes(name)
}

/** How a person signs in: with Google or Facebook, or with an email and a password. */
export type SignInMethod = AuthProvider | 'email'

/** Sizes of the columns of a user; longer text from a provider is cut to fit. */
export const USER_LIMITS = {
  /** As long as an email, which is the provider id of an email account. */
  providerIdMax: 254,
  nameMax: 120,
  emailMax: 254,
}

/** How long a password may be, in characters. The upper limit keeps hashing cheap. */
export const PASSWORD_LIMITS = {
  min: 8,
  max: 128,
}

/**
 * Why a sign-in with Google or Facebook did not work. The server sends it to the sign-in page
 * as /login?error=<reason>&provider=<name>, and the page has the words for each.
 */
export type SignInFailure =
  /** The server has no keys for this provider (see backend/.env.example). */
  | 'not-set-up'
  /** The person pressed "Cancel" at the provider. */
  | 'cancelled'
  /** Anything else: the provider did not answer, or the answer could not be trusted. */
  | 'failed'

/**
 * The longest `next` kept (the page to open after a sign-in, /login?next=…). Long enough for
 * a word picked up on another site (/app/capture?term=…&context=…&url=…), short enough for
 * the cookie the server keeps it in while the person is at Google or Facebook.
 */
export const NEXT_PATH_MAX = 2000

/**
 * `next` when it is a page of the notebook (/app or below), else null. Anything else, such as
 * another site's address, is refused, so a link cannot send a person off the app after a
 * sign-in. The sign-in page and the server check it the same way.
 */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== 'string' || next.length > NEXT_PATH_MAX) return null
  // No line breaks or other control characters.
  if (Array.from(next).some((character) => character.charCodeAt(0) < 32)) return null
  if (!/^\/app(?:[/?#]|$)/.test(next) || next.includes('\\') || next.includes('//')) return null
  return next
}
