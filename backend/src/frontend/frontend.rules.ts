/**
 * How the backend serves the built frontend (frontend/dist) when it runs alone, as in the
 * Docker image. In development Vite serves the frontend and none of this is used.
 */

/** Hashed files under /assets/: a new build gives them new names, so they never change. */
export const FOREVER = 'public, max-age=31536000, immutable'

/**
 * Everything else (index.html, sw.js, the manifest, icons): the browser asks again every time
 * and gets a cheap 304 when nothing changed. sw.js above all must never be kept: a stale copy
 * would keep every visitor on the old version of the app.
 */
export const ALWAYS_ASK = 'no-cache'

/** The Cache-Control header for a file of the build, given its path inside frontend/dist. */
export function cacheControlFor(pathInDist: string): string {
  const path = pathInDist.split('\\').join('/').replace(/^\/+/, '')
  return path.startsWith('assets/') ? FOREVER : ALWAYS_ASK
}

/**
 * True when a request should be answered with index.html, which then draws the right screen:
 * a GET or HEAD for a page of the app (/, /app, /app/topics/42, /login…). Never for /api,
 * whose unknown addresses stay a JSON 404, and never for a missing file such as
 * /favicon.ico, which stays a 404 rather than an HTML page.
 */
export function isAppPage(method: string, pathname: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false
  if (pathname === '/api' || pathname.startsWith('/api/')) return false
  const lastPart = pathname.slice(pathname.lastIndexOf('/') + 1)
  return !lastPart.includes('.')
}
