import type { ReactNode } from 'react'
import { useInView } from './useInView.ts'

const INKS = {
  butter: 'linear-gradient(100deg, var(--color-butter), #ffe08a)',
  sunset: 'linear-gradient(100deg, var(--color-peach), var(--color-rose) 55%, var(--color-lilac))',
  mint: 'linear-gradient(100deg, var(--color-mint), #a9ebc9)',
  lilac: 'linear-gradient(100deg, var(--color-lilac), #cfc0ff)',
} as const

interface MarkProps {
  children: ReactNode
  ink?: keyof typeof INKS
  /** Milliseconds to wait after the text comes into view. */
  delay?: number
  /** Force the stroke on or off instead of waiting for the text to scroll into view. */
  drawn?: boolean
}

/**
 * A highlighter stroke that sweeps across its text: slightly tilted with uneven ends, like a
 * real pen. The marked text stays on one line.
 */
export function Mark({ children, ink = 'butter', delay = 250, drawn }: MarkProps) {
  const [ref, inView] = useInView<HTMLSpanElement>(0.6)
  const on = drawn ?? inView
  return (
    <span ref={ref} className="relative isolate inline-block">
      <span
        aria-hidden
        className={`absolute -inset-x-[0.1em] bottom-[0.1em] -z-10 h-[0.42em] origin-left -rotate-1 rounded-[0.12em_0.45em_0.18em_0.5em] transition-[scale] duration-1000 ease-soft ${
          on ? 'scale-x-100' : 'scale-x-0'
        }`}
        style={{ backgroundImage: INKS[ink], transitionDelay: `${delay}ms` }}
      />
      {children}
    </span>
  )
}
