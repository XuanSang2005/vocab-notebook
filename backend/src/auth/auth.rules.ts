/** The services a person can sign in with. The name is part of the URL: /api/auth/google. */
export const AUTH_PROVIDERS = ['google', 'facebook'] as const

export type AuthProvider = (typeof AUTH_PROVIDERS)[number]

/** True when `name` is one of the providers. Narrows a URL segment to `AuthProvider`. */
export function isAuthProvider(name: string): name is AuthProvider {
  return (AUTH_PROVIDERS as readonly string[]).includes(name)
}

/**
 * How a user signs in: with Google or Facebook, or with an email and a password. Stored in
 * `users.provider`. For 'email', `users.provider_id` is the email, trimmed and in lower case.
 */
export type SignInMethod = AuthProvider | 'email'

/** Sizes of the columns in user.entity.ts; longer text from a provider is cut to fit. */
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

/** What the email sign-up and sign-in answer with when something is wrong. */
export const AUTH_MESSAGES = {
  nameRequired: 'Name is required.',
  nameNotText: 'Name must be text.',
  nameEmpty: 'Name must not be empty.',
  nameTooLong: `Name must be at most ${USER_LIMITS.nameMax} characters.`,
  emailRequired: 'Email is required.',
  emailInvalid: 'That does not look like an email address.',
  emailTooLong: `Email must be at most ${USER_LIMITS.emailMax} characters.`,
  passwordRequired: 'Password is required.',
  passwordNotText: 'Password must be text.',
  passwordTooShort: `Use at least ${PASSWORD_LIMITS.min} characters for your password.`,
  passwordTooLong: `Password must be at most ${PASSWORD_LIMITS.max} characters.`,
  emailTaken: 'There is already an account with this email. Sign in instead.',
  /** One message for an unknown email and a wrong password, so it does not tell which. */
  wrongCredentials: 'Wrong email or password.',
  notSetUp: 'Signing in is not set up on this server yet.',
}

/** An email as it is stored and looked up: without spaces around it, in lower case. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** The cookie that says who is signed in. Holds a signed token, see session-token.ts. */
export const SESSION_COOKIE = 'vn_session'

/** How long a sign-in lasts, in milliseconds: 30 days. */
export const SESSION_LIFETIME = 30 * 24 * 60 * 60 * 1000

/** The cookie that remembers the `state` sent to the provider, until the person comes back. */
export const STATE_COOKIE = 'vn_oauth_state'

/**
 * The cookie that remembers which notebook page to open after a sign-in with Google or
 * Facebook (the `next` of /login?next=…), until the person comes back from the provider.
 */
export const NEXT_COOKIE = 'vn_oauth_next'

/**
 * The longest `next` kept. Long enough for a word picked up on another site
 * (/app/capture?term=…&context=…&url=…), short enough for the cookie that holds it. The
 * frontend's safeNextPath (frontend/src/pages/login/socialSignIn.ts) uses the same.
 */
export const NEXT_PATH_MAX = 2000

/**
 * `next` when it is a page of the notebook (/app or below), else null. Anything else, such as
 * another site's address, is refused, so a link cannot send a person off the app after a sign-in.
 */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== 'string' || next.length > NEXT_PATH_MAX) return null
  // No line breaks or other control characters.
  if (Array.from(next).some((character) => character.charCodeAt(0) < 32)) return null
  if (!/^\/app(?:[/?#]|$)/.test(next) || next.includes('\\') || next.includes('//')) return null
  return next
}

/** How long the person has to finish at the provider, in milliseconds: 10 minutes. */
export const STATE_LIFETIME = 10 * 60 * 1000

/**
 * Why a sign-in did not work. Sent to the sign-in page as /login?error=<reason>&provider=<name>;
 * the page has the words for each (frontend/src/pages/login/socialSignIn.ts).
 */
export type SignInFailure =
  /** The server has no keys for this provider (see backend/.env.example). */
  | 'not-set-up'
  /** The person pressed "Cancel" at the provider. */
  | 'cancelled'
  /** Anything else: the provider did not answer, or the answer could not be trusted. */
  | 'failed'
