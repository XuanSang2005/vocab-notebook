import type { SocialProvider } from '../../api/auth.ts'

/** The providers as their buttons name them, in the order the buttons are shown. */
export const SOCIAL_PROVIDERS: { id: SocialProvider; name: string }[] = [
  { id: 'google', name: 'Google' },
  { id: 'facebook', name: 'Facebook' },
]

/**
 * What to tell a person the server sent back to /login?error=<reason>&provider=<name>
 * (the reasons are in backend/src/auth/auth.rules.ts). Null when the address has no error.
 */
export function socialFailureMessage(error: string | null, provider: string | null): string | null {
  if (!error) return null
  const name = SOCIAL_PROVIDERS.find((known) => known.id === provider)?.name ?? 'that account'

  if (error === 'cancelled') return `You cancelled the ${name} sign-in, so you are not signed in.`
  if (error === 'not-set-up') return `Signing in with ${name} is not set up on this server yet.`
  return `Could not sign you in with ${name}. Please try again.`
}

/**
 * The longest `next` kept: room for a word picked up on another site
 * (/app/capture?term=…&context=…&url=…). The server's NEXT_PATH_MAX is the same.
 */
const NEXT_PATH_MAX = 2000

/**
 * `next` from /login?next=… when it is a notebook page (/app or below), else null. Anything
 * else, such as another site's address, is ignored, so a link cannot send a person off the
 * app after they sign in. The server checks the same for Google and Facebook.
 */
export function safeNextPath(next: string | null): string | null {
  if (!next || next.length > NEXT_PATH_MAX) return null
  if (!/^\/app(?:[/?#]|$)/.test(next) || next.includes('\\') || next.includes('//')) return null
  if (Array.from(next).some((character) => character.charCodeAt(0) < 32)) return null
  return next
}
