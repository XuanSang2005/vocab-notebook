import { useSyncExternalStore } from 'react'

/** Chrome's and Edge's "this site can be installed" event (not in TypeScript's DOM types). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function setDeferred(event: BeforeInstallPromptEvent | null) {
  deferred = event
  for (const listener of listeners) listener()
}

/**
 * Keeps the browser's offer to install the app, so the profile menu can make it later with
 * "Install app". Call once at start-up: the browser makes the offer early, often before React
 * has drawn anything. Browsers without the event (Safari, Firefox) never show the item.
 */
export function listenForInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Instead of the browser's own banner, the offer waits in the profile menu.
    event.preventDefault()
    setDeferred(event as BeforeInstallPromptEvent)
  })
  window.addEventListener('appinstalled', () => setDeferred(null))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * A function that asks the browser to install the app, or null when it cannot be installed
 * from here (already installed, or a browser that does not offer it).
 */
export function useInstallApp(): (() => Promise<void>) | null {
  const event = useSyncExternalStore(
    subscribe,
    () => deferred,
    () => null,
  )
  if (!event) return null
  return async () => {
    // The browser's offer can be made only once; after that it sends a new one if it wants.
    setDeferred(null)
    await event.prompt()
  }
}
