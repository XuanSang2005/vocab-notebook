import { useEffect, useState } from 'react'

/** How long the count takes, in milliseconds. */
const DURATION = 1100

/**
 * `target`, counted up from 0 when the page opens (fast at first, slowing at the end).
 * Straight to `target` when the person asks for less motion, or when the browser cannot say
 * (tests). Only for showing: put the real number next to it for screen readers.
 */
export function useCountUp(target: number): number {
  const calm =
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState(calm ? target : 0)

  useEffect(() => {
    if (calm) return
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min((now - start) / DURATION, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setShown(Math.round(target * eased))
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, calm])

  return calm ? target : shown
}
