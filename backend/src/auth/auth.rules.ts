import { PASSWORD_LIMITS, USER_LIMITS } from '@inkling/shared'

/**
 * The rules of signing in that only the server applies. The providers, the limits of an
 * account, `safeNextPath` and the reasons a sign-in fails are shared with the frontend
 * (@inkling/shared, shared/src/auth.ts). `users.provider` stores a `SignInMethod`; for
 * 'email', `users.provider_id` is the email, trimmed and in lower case.
 */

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

/** How long the person has to finish at the provider, in milliseconds: 10 minutes. */
export const STATE_LIFETIME = 10 * 60 * 1000
