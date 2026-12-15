/**
 * The rules behind review reminders in the service worker (sw.ts): what a push message shows,
 * and which open window a tap on it brings forward. Kept apart from sw.ts so they can be
 * tested without a worker.
 */

/** Where a reminder leads when the message names no page. */
export const REVIEW_PAGE = '/app/review'

/** What a reminder shows, and the page of the app a tap on it opens. */
export interface Reminder {
  title: string
  body: string
  url: string
}

const PLAIN: Reminder = {
  title: 'Time to review',
  body: 'Some words are waiting for you.',
  url: REVIEW_PAGE,
}

/**
 * The reminder in a push message's data (`event.data`), sent by the backend as JSON
 * `{ title, body, url }`. Anything missing or broken falls back to a plain reminder: a push
 * message must always show a notification, or the browser shows one of its own.
 */
export function readReminder(data: { json(): unknown } | null, origin: string): Reminder {
  let sent: Partial<Record<keyof Reminder, unknown>> = {}
  try {
    const value = data?.json()
    if (value && typeof value === 'object') sent = value
  } catch {
    // Not JSON: the plain reminder it is.
  }
  const text = (value: unknown, fallback: string) =>
    typeof value === 'string' && value.trim() !== '' ? value : fallback
  return {
    title: text(sent.title, PLAIN.title),
    body: text(sent.body, PLAIN.body),
    url: pageOfApp(sent.url, origin),
  }
}

/** `url` as a path of the app (`/app/review`), or the review page when it is anywhere else. */
function pageOfApp(url: unknown, origin: string): string {
  if (typeof url !== 'string') return REVIEW_PAGE
  try {
    const parsed = new URL(url, origin)
    if (parsed.origin !== origin) return REVIEW_PAGE
    return parsed.pathname + parsed.search
  } catch {
    return REVIEW_PAGE
  }
}

/** The parts of a `WindowClient` the choice depends on. */
export interface WindowFacts {
  url: string
  focused: boolean
  visibilityState: string
}

/**
 * The open window of the app a tap should bring forward: the focused one, else one that can
 * be seen, else any. Null when no window of the app is open (then a new one is opened).
 */
export function chooseWindow<T extends WindowFacts>(
  windows: readonly T[],
  origin: string,
): T | null {
  const ours = windows.filter((window) => new URL(window.url).origin === origin)
  return (
    ours.find((window) => window.focused) ??
    ours.find((window) => window.visibilityState === 'visible') ??
    ours[0] ??
    null
  )
}

/** The message a window gets when a reminder is tapped: go to `url` without reloading. */
export interface OpenPageMessage {
  type: 'OPEN_PAGE'
  url: string
}
