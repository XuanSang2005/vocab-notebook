/**
 * The service worker: lets the installed app open without a connection.
 *
 * It is built on its own into dist/sw.js by vite-plugins/serviceWorker.ts, which fills in
 * the list of files to save and the version. It only exists in production builds; main.tsx
 * registers it (see src/pwa/serviceWorker.ts).
 *
 * - On install it saves this version's files (the app shell) in a cache named after it.
 * - On activate it deletes the caches of older versions.
 * - How each request is answered is decided in routing.ts. The API is never cached.
 * - A new version waits until the page says "SKIP_WAITING" (the "Reload" button of the update
 *   toast), so a page never runs half old and half new.
 * - Review reminders arrive as push messages from the backend; the worker shows them, and a
 *   tap brings the app forward on the review page (rules in notifications.ts).
 */
import { chooseWindow, type OpenPageMessage, readReminder } from './notifications.ts'
import { chooseStrategy } from './routing.ts'

declare const self: ServiceWorkerGlobalScope
/** Paths of every file of this build, such as `/assets/index-abc123.js`. Set at build time. */
declare const __PRECACHE__: string[]
/** Changes whenever any of those files does. Set at build time. */
declare const __CACHE_VERSION__: string

const CACHE_PREFIX = 'vocab-notebook-'
const CACHE = `${CACHE_PREFIX}${__CACHE_VERSION__}`
const APP_SHELL = '/index.html'
const precached = new Set(__PRECACHE__)

self.addEventListener('install', (event) => {
  event.waitUntil(saveAppShell())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(CACHE_PREFIX) && name !== CACHE) await caches.delete(name)
      }
      // The very first install takes over the open page at once, so it works offline
      // without a reload. Later versions only get here after "Reload".
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if ((event.data as { type?: unknown } | null)?.type === 'SKIP_WAITING') void self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const strategy = chooseStrategy(event.request, self.location.origin, precached)
  // Not calling respondWith lets the browser go to the server exactly as without a worker.
  if (strategy === 'network') return

  if (strategy === 'app-shell') event.respondWith(fromCache(APP_SHELL, event.request))
  else if (strategy === 'precached') event.respondWith(fromCache(event.request, event.request))
  else event.respondWith(keepOnceFetched(event.request))
})

self.addEventListener('push', (event) => {
  const reminder = readReminder(event.data, self.location.origin)
  event.waitUntil(
    self.registration.showNotification(reminder.title, {
      body: reminder.body,
      icon: '/icons/icon-192.png',
      // No `badge`: Android draws it as a one-colour silhouette, and the full-colour icon on its
      // square background would show as a plain white square. The browser's own bell is used.
      // A newer reminder replaces one that is still showing, rather than piling up.
      tag: 'review-reminder',
      data: { url: reminder.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data as { url?: string } | null)?.url ?? '/app/review'
  event.waitUntil(openPage(url))
})

/**
 * Brings the app forward on `url`: an open window is focused and asked to go there itself
 * (src/pwa/reminderClicks.ts), so the page changes without a reload; with no window open,
 * a new one opens on it.
 */
async function openPage(url: string): Promise<void> {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const open = chooseWindow(windows, self.location.origin)
  if (!open) {
    await self.clients.openWindow(url)
    return
  }
  await open.focus()
  open.postMessage({ type: 'OPEN_PAGE', url } satisfies OpenPageMessage)
}

/** Saves every file of this build. Installing fails (and is retried later) if one is missing. */
async function saveAppShell(): Promise<void> {
  const cache = await caches.open(CACHE)
  await Promise.all(
    [...precached].map(async (path) => {
      // `reload` skips the browser's HTTP cache, which may still hold the previous version.
      const response = await fetch(new Request(path, { cache: 'reload' }))
      if (!response.ok) throw new Error(`Could not save ${path} (${response.status})`)
      await cache.put(path, await withoutRedirect(response))
    }),
  )
}

/**
 * How saved files are looked up. `ignoreVary`: a server may answer with `Vary: Origin`, and
 * the page asks for its scripts with an Origin header that the install did not send, so a
 * strict match would miss them and the app would not start offline.
 */
const MATCH: CacheQueryOptions = { ignoreSearch: true, ignoreVary: true }

/** The saved copy of `key`, or what the server answers to `request` if there is none. */
async function fromCache(key: RequestInfo, request: Request): Promise<Response> {
  const cache = await caches.open(CACHE)
  return (await cache.match(key, MATCH)) ?? fetch(request)
}

/** The saved copy, or the server's answer, which is saved for next time. */
async function keepOnceFetched(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE)
  const saved = await cache.match(request, MATCH)
  if (saved) return saved
  const response = await fetch(request)
  if (response.ok && response.type === 'basic') await cache.put(request, response.clone())
  return response
}

/**
 * A server may answer /index.html with a redirect to /. The browser refuses to open a page
 * from a redirected response that a worker hands it, so keep a plain copy instead.
 */
async function withoutRedirect(response: Response): Promise<Response> {
  if (!response.redirected) return response
  return new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  })
}
