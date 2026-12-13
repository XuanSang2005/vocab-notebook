import { useMemo, useSyncExternalStore } from 'react'
import { readStoredSession, watchSession, type Session } from '../api/auth.ts'

/** Who is signed in, or null. The component re-renders when that changes. */
export function useSession(): Session | null {
  const stored = useSyncExternalStore(watchSession, readStoredSession, () => null)

  return useMemo(() => {
    if (!stored) return null
    try {
      const session = JSON.parse(stored) as Partial<Session>
      const email = typeof session.email === 'string' ? session.email : null
      const name = typeof session.name === 'string' ? session.name : undefined
      // A session names the person one way or the other.
      if (email === null && name === undefined) return null
      return {
        email,
        name,
        avatarUrl: typeof session.avatarUrl === 'string' ? session.avatarUrl : null,
        provider:
          session.provider === 'google' ||
          session.provider === 'facebook' ||
          session.provider === 'email'
            ? session.provider
            : undefined,
      }
    } catch {
      return null
    }
  }, [stored])
}
