import { useSyncExternalStore } from 'react'
import { followReminderClicks } from './reminderClicks.ts'

/** The parts of `navigator.serviceWorker` the update flow uses. */
type Container = Pick<ServiceWorkerContainer, 'controller' | 'addEventListener'>
/** The parts of a `ServiceWorkerRegistration` the update flow uses. */
type Registration = Pick<
  ServiceWorkerRegistration,
  'waiting' | 'installing' | 'addEventListener' | 'update'
>

/**
 * Follows the service worker's updates for one page. A new version installs in the
 * background and then waits; `waiting()` is it, and `apply()` (the "Reload" button) lets it take
 * over and reloads the page once it has.
 */
export function createUpdates(container: Container, reload: () => void) {
  let waiting: ServiceWorker | null = null
  const listeners = new Set<() => void>()

  function setWaiting(worker: ServiceWorker) {
    waiting = worker
    for (const listener of listeners) listener()
  }

  return {
    /** Starts listening to `registration` for a version that is ready and waiting. */
    follow(registration: Registration) {
      // With no worker in charge yet this is the first install, not an update: nothing to offer.
      if (registration.waiting && container.controller) setWaiting(registration.waiting)
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && container.controller) setWaiting(worker)
        })
      })
    },
    waiting: () => waiting,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    apply() {
      if (!waiting) return
      container.addEventListener('controllerchange', () => reload(), { once: true })
      waiting.postMessage({ type: 'SKIP_WAITING' })
    },
  }
}

/** The page's one update follower; it never has an update without a service worker. */
const updates = createUpdates(
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator
    ? navigator.serviceWorker
    : { controller: null, addEventListener: () => {} },
  () => window.location.reload(),
)

/**
 * Registers the service worker (dist/sw.js), in production builds only: `vite dev` and the
 * tests never get one, so they never serve a stale page.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  // A tapped review reminder asks the open window to show the review page.
  followReminderClicks(navigator.serviceWorker)
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js')
      updates.follow(registration)
      // An installed app can stay open for days: look for a new version whenever it comes
      // back to the front, not only when it is opened.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration.update().catch(() => {})
      })
    } catch {
      // Without a worker the app still works; it just does not open offline.
    }
  })
}

/** True once a new version is ready; the component re-renders when that changes. */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    updates.subscribe,
    () => updates.waiting() !== null,
    () => false,
  )
}

/** Switches to the new version and reloads the page. */
export function applyUpdate(): void {
  updates.apply()
}
