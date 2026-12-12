import { useSyncExternalStore } from 'react'

function watchOnline(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/**
 * False while the device has no network connection; the component re-renders when that changes.
 * The browser can only tell "no network at all": a connection that is there but does not reach
 * the server still counts as online.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(
    watchOnline,
    () => navigator.onLine,
    () => true,
  )
}
