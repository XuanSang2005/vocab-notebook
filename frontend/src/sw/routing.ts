/**
 * How the service worker answers one request:
 *
 * - `network`: it stays out of the way and the browser asks the server as usual. Used for the
 *   API (sign-in cookies and the person's words must never come from a cache), for the
 *   Google and Facebook sign-in redirects under /api/auth, and for anything not ours.
 * - `app-shell`: a page of the app (/app, /app/topics/42, /login…). Every page is the same
 *   index.html, which then draws the right screen, so the saved copy is used and the app opens
 *   without a connection.
 * - `precached`: a file saved when this version was installed (scripts, styles, fonts, icons).
 * - `immutable-asset`: a file under /assets/ that was not saved at install. Its name changes
 *   whenever its content does, so once fetched it is kept.
 */
export type Strategy = 'network' | 'app-shell' | 'precached' | 'immutable-asset'

/** The parts of a `Request` the choice depends on. */
export interface RequestFacts {
  method: string
  url: string
  /** `navigate` when the browser is opening a page, rather than fetching something for one. */
  mode: string
}

/**
 * Chooses how to answer `request`. `origin` is the app's own origin; `precached` holds the
 * paths saved at install (as `/assets/index-abc123.js`).
 */
export function chooseStrategy(
  request: RequestFacts,
  origin: string,
  precached: ReadonlySet<string>,
): Strategy {
  if (request.method !== 'GET') return 'network'

  const url = new URL(request.url)
  if (url.origin !== origin) return 'network'
  if (isApi(url.pathname)) return 'network'

  if (precached.has(url.pathname)) return 'precached'
  if (request.mode === 'navigate') {
    // /robots.txt typed in the address bar is a file, not a page of the app.
    return looksLikeFile(url.pathname) ? 'network' : 'app-shell'
  }
  if (url.pathname.startsWith('/assets/')) return 'immutable-asset'
  return 'network'
}

/** True for /api and everything under it. */
export function isApi(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/')
}

/** True when the last part of the path has an extension, like `/favicon.svg`. */
function looksLikeFile(pathname: string): boolean {
  const lastPart = pathname.slice(pathname.lastIndexOf('/') + 1)
  return lastPart.includes('.')
}
