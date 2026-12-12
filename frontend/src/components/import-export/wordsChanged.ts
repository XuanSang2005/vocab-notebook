import { useEffect, useRef } from 'react'

/** Who wants to hear that many words were added at once. See `useWordsChanged`. */
const listeners = new Set<() => void>()

/** Tells every page that listens (`useWordsChanged`) that words were added, by an import. */
export function announceWordsChanged(): void {
  for (const listener of listeners) listener()
}

/**
 * Calls `onChange` each time words are added by an import, wherever it was started (a topic's
 * page or the account menu), for example to load a list again. The latest `onChange` is
 * always the one called.
 */
export function useWordsChanged(onChange: () => void): void {
  const latest = useRef(onChange)
  useEffect(() => {
    latest.current = onChange
  })
  useEffect(() => {
    const listener = () => latest.current()
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])
}
