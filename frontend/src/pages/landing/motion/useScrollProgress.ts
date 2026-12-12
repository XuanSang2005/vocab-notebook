import { useEffect, useRef } from 'react'

/**
 * How an element's scroll progress (0 to 1) is measured:
 * - `pinned`: a tall section with a sticky child; 0 when the child pins, 1 when it lets go.
 * - `passing`: 0 as the element's top enters the viewport, 1 as its bottom leaves.
 * - `leaving`: 0 while the element's top is at the top of the viewport, 1 once it has scrolled away.
 */
export type ScrollMode = 'pinned' | 'passing' | 'leaving'

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/**
 * Tracks an element's scroll progress. The value is written to the element as the CSS variable
 * `--p`, so children can animate with `calc()` and no re-render; pass `onChange` only when React
 * state has to follow the scroll.
 */
export function useScrollProgress<T extends HTMLElement>(
  mode: ScrollMode,
  onChange?: (progress: number) => void,
) {
  const ref = useRef<T>(null)
  const latestOnChange = useRef(onChange)

  useEffect(() => {
    latestOnChange.current = onChange
  })

  useEffect(() => {
    const el = ref.current
    if (!el) return

    let frame = 0
    const measure = () => {
      frame = 0
      const rect = el.getBoundingClientRect()
      const viewport = window.innerHeight
      let progress: number
      if (mode === 'pinned') progress = -rect.top / Math.max(1, rect.height - viewport)
      else if (mode === 'passing') progress = (viewport - rect.top) / (viewport + rect.height)
      else progress = -rect.top / Math.max(1, rect.height)
      progress = clamp01(progress)
      el.style.setProperty('--p', progress.toFixed(4))
      latestOnChange.current?.(progress)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }

    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [mode])

  return ref
}
