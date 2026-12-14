import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/**
 * What a link passes as its `state` to bring the learner back to where they were scrolled on
 * the page it opens, like the browser's Back button (see `useScrollMemory`).
 */
export const RETURN_STATE = { returning: true } as const

const STORAGE_KEY = 'inkling:scroll'

/** How many frames to keep trying while the page is still too short to scroll that far. */
const MAX_TRIES = 30

function readAll(): Record<string, number> {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? '{}') as unknown
    return saved && typeof saved === 'object' && !Array.isArray(saved)
      ? (saved as Record<string, number>)
      : {}
  } catch {
    return {}
  }
}

function save(key: string, y: number) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readAll(), [key]: y }))
  } catch {
    // Storage can be blocked or full: the page then opens at the top, as it used to.
  }
}

/**
 * Remembers how far down the page the learner has scrolled, for this page and address, and
 * takes them back there when they return: with the browser's Back button, or a link that
 * passes `RETURN_STATE`. Opening the page any other way starts at the top, as usual.
 *
 * `ready` says the page has drawn what it is waiting for: a page that loads its content is
 * short until then, too short to scroll back down. Positions are kept for this tab only.
 */
export function useScrollMemory(ready: boolean): void {
  const location = useLocation()
  const navigationType = useNavigationType()
  const key = `${location.pathname}${location.search}`
  const returning =
    navigationType === 'POP' ||
    (location.state as { returning?: unknown } | null)?.returning === true
  // Until the position is back, scrolling (the browser clamping a short page, say) must not
  // overwrite the one to go back to.
  const settled = useRef(!returning)
  // False from the moment the page is taken off the screen. Leaving for a shorter page makes
  // the browser scroll up before the scroll listener is removed (that happens after the next
  // page is drawn): that is not the learner scrolling. A layout effect's clean-up runs at once.
  const here = useRef(true)
  useLayoutEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [key])

  useEffect(() => {
    if (!ready) return
    let frame = 0
    let tries = 0
    const target = returning ? readAll()[key] : undefined

    function restore() {
      if (target === undefined) {
        settled.current = true
        return
      }
      const room = document.documentElement.scrollHeight - window.innerHeight
      window.scrollTo(0, Math.min(target, Math.max(room, 0)))
      // Content still arriving (pictures, a late part of the list): try again a little later.
      if (room < target && ++tries < MAX_TRIES) frame = requestAnimationFrame(restore)
      else settled.current = true
    }
    if (!settled.current) frame = requestAnimationFrame(restore)

    let pending = 0
    function onScroll() {
      if (!settled.current || !here.current || pending) return
      pending = requestAnimationFrame(() => {
        pending = 0
        if (here.current) save(key, window.scrollY)
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(pending)
      window.removeEventListener('scroll', onScroll)
    }
  }, [ready, key, returning])
}
