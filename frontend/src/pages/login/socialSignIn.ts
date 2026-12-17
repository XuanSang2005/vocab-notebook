import type { SocialProvider } from '../../api/auth.ts'

/** The providers as their buttons name them, in the order the buttons are shown. */
export const SOCIAL_PROVIDERS: { id: SocialProvider; name: string }[] = [
  { id: 'google', name: 'Google' },
  { id: 'facebook', name: 'Facebook' },
]

/**
 * What to tell a person the server sent back to /login?error=<reason>&provider=<name>
 * (the reasons are `SignInFailure` in shared/src/auth.ts). Null when the address has no error.
 */
export function socialFailureMessage(error: string | null, provider: string | null): string | null {
  if (!error) return null
  const name = SOCIAL_PROVIDERS.find((known) => known.id === provider)?.name ?? 'that account'

  if (error === 'cancelled') return `You cancelled the ${name} sign-in, so you are not signed in.`
  if (error === 'not-set-up') return `Signing in with ${name} is not set up on this server yet.`
  return `Could not sign you in with ${name}. Please try again.`
}

/**
 * `next` from /login?next=… when it is a notebook page (/app or below), else null. The server
 * checks the same for Google and Facebook with the very same function (shared/src/auth.ts).
 */
export { safeNextPath } from '@inkling/shared'
