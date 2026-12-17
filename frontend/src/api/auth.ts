import type { AuthProvider, SignInMethod } from '@inkling/shared'
import { json, onSignedOut, request } from './http.ts'

/** What the sign-in form sends. */
export interface Credentials {
  email: string
  password: string
}

/** What the "Create account" form sends. */
export interface NewAccount extends Credentials {
  name: string
}

/**
 * The services a person can sign in with (the name is part of the URL: /api/auth/google), and
 * how a person signed in: one of them, or an email and a password. Shared with the server.
 */
export type SocialProvider = AuthProvider
export type { SignInMethod }

/** Who is signed in, as far as this browser knows. */
export interface Session {
  /** Null for a Facebook account that shares no email. */
  email: string | null
  /** The name from Google or Facebook, or the one given when the account was made. */
  name?: string
  /** The address of the profile picture, when the provider gave one. */
  avatarUrl?: string | null
  /** How the person signed in. */
  provider?: SignInMethod
}

/** The user as the server sends them: GET /api/auth/session, sign-up and sign-in. */
interface ServerUser {
  name: string
  email: string | null
  avatarUrl: string | null
  provider: SignInMethod
}

/** The answer of GET /api/auth/session, POST /api/auth/sign-up and POST /api/auth/sign-in. */
interface ServerSession {
  user: ServerUser | null
}

const SESSION_KEY = 'vocab-notebook:session'
const SESSION_CHANGED = 'vocab-notebook:session-changed'

/** Where the session is kept when the browser blocks storage: only until the page reloads. */
let unstoredSession: string | null = null

// The server said "sign in first" (401) on some page: whatever this browser remembers is out
// of date. Forgetting it is enough; the notebook pages then send the person to /login.
onSignedOut(() => writeSession(null))

/**
 * Signs in with an email and a password. The server sets the session cookie. Rejects with an
 * `ApiError` whose message can be shown ("Wrong email or password.").
 */
export async function signIn(credentials: Credentials): Promise<void> {
  const answer = await request<ServerSession>('/api/auth/sign-in', json('POST', credentials))
  remember(answer.user)
}

/**
 * Makes an account with a name, an email and a password, and signs in with it. Rejects with
 * an `ApiError` whose message can be shown (for example when the email has an account).
 */
export async function signUp(account: NewAccount): Promise<void> {
  const answer = await request<ServerSession>('/api/auth/sign-up', json('POST', account))
  remember(answer.user)
}

/**
 * Where the "Google" and "Facebook" buttons lead. This is a real sign-in: the server sends
 * the browser to the provider, and the provider sends it back to the notebook, signed in, on
 * the page `next` when one is given (a notebook address such as /app/topics/…).
 * A plain link (not a router link), because the browser must leave the app.
 */
export const socialSignInUrl = (provider: SocialProvider, next?: string | null) =>
  next ? `/api/auth/${provider}?next=${encodeURIComponent(next)}` : `/api/auth/${provider}`

/**
 * Asks the server who is signed in and makes this browser remember the same. This is also
 * how a person arriving back from Google or Facebook becomes signed in here.
 *
 * The sign-in itself is a cookie that scripts cannot read; what is stored here is only the
 * name and picture for the top bar, and the hint that someone is signed in.
 */
export async function syncSession(): Promise<void> {
  let answer: ServerSession
  try {
    answer = await request<ServerSession>('/api/auth/session')
  } catch {
    // The server cannot be reached: keep what this browser remembers.
    return
  }
  // Not an answer from our server (a proxy page, for example): keep what is remembered.
  if (typeof answer !== 'object' || answer === null || !('user' in answer)) return
  remember(answer.user)
}

/** The first check with the server, shared by everyone who waits for it. */
let firstCheck: Promise<void> | null = null
let checked = false

/**
 * Asks the server who is signed in, once per page load: later calls get the same answer.
 * The notebook pages wait for it before deciding that nobody is signed in.
 */
export function checkSession(): Promise<void> {
  firstCheck ??= syncSession().finally(() => {
    checked = true
  })
  return firstCheck
}

/** True once `checkSession` has had its answer (or found the server unreachable). */
export function isSessionChecked(): boolean {
  return checked
}

/**
 * True from the moment the person signs out until someone signs in again on this page. The
 * notebook pages then send them to the plain sign-in page, not to one that would bring them
 * back where they were (RequireSignIn): they left on purpose.
 */
let signedOutByChoice = false

/** True when the person signed out themselves (see `signedOutByChoice`). */
export function isSignedOutByChoice(): boolean {
  return signedOutByChoice
}

/**
 * Forgets who was signed in, on this browser and on the server. The page need not wait for
 * the server (the returned promise never rejects). If the request is lost, the cookie outlives
 * this page and the person is signed in again the next time the app starts.
 */
export function signOut(): Promise<void> {
  signedOutByChoice = true
  writeSession(null)
  return request<void>('/api/auth/sign-out', { method: 'POST' }).catch(() => {})
}

/** The stored session exactly as saved (JSON text), or null. Read it through `useSession`. */
export function readStoredSession(): string | null {
  try {
    return window.localStorage.getItem(SESSION_KEY)
  } catch {
    // Storage can be blocked (private mode, strict settings).
    return unstoredSession
  }
}

/** Calls `notify` whenever the session changes, in this tab or another. Returns the undo. */
export function watchSession(notify: () => void) {
  window.addEventListener(SESSION_CHANGED, notify)
  window.addEventListener('storage', notify)
  return () => {
    window.removeEventListener(SESSION_CHANGED, notify)
    window.removeEventListener('storage', notify)
  }
}

/** Remembers the user the server named, or forgets the session when it named nobody. */
function remember(user: ServerUser | null) {
  if (!user) {
    writeSession(null)
    return
  }
  const { name, email, avatarUrl, provider } = user
  writeSession(JSON.stringify({ email, name, avatarUrl, provider } satisfies Session))
}

function writeSession(value: string | null) {
  if (value !== null) signedOutByChoice = false
  // Nothing changed: no need to wake up every component that shows the session.
  if (value === readStoredSession()) return
  try {
    if (value === null) window.localStorage.removeItem(SESSION_KEY)
    else window.localStorage.setItem(SESSION_KEY, value)
  } catch {
    // Without storage the session lasts until the page reloads, when the server is asked again.
    unstoredSession = value
  }
  window.dispatchEvent(new Event(SESSION_CHANGED))
}
