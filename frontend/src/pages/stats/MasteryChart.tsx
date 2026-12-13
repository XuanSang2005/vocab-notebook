import { useEffect, useState } from 'react'
import { countLabel } from '../../components/word-list/filters.ts'
import type { ProgressStats } from '../../types/progress.ts'
import { MASTERY, MASTERY_ORDER } from './stats.ts'
import { useCountUp } from './useCountUp.ts'

/** The ring's radius in the 120 × 120 drawing, the length of its line, and the gap between parts. */
const RADIUS = 48
const LENGTH = 2 * Math.PI * RADIUS
const GAP = 3

/**
 * Where the words stand in spaced repetition: a ring split by state (new, learning,
 * relearning, learned) that draws itself when the page opens, with the share of learned words
 * in the middle, and a list that gives each count with a thin bar. The ring is only a picture;
 * the list says the same in words.
 */
export function MasteryChart({ mastery }: { mastery: ProgressStats['mastery'] }) {
  const total = MASTERY_ORDER.reduce((sum, state) => sum + mastery[state], 0)
  const learned = total > 0 ? Math.round((mastery.review / total) * 100) : 0
  const shownLearned = useCountUp(learned)
  const parts = MASTERY_ORDER.filter((state) => mastery[state] > 0)

  // The ring starts empty and grows to its shares on the next frame, so the change animates.
  const [drawn, setDrawn] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDrawn(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  // Each part starts where the ones before it ended.
  const arcs = parts.map((state, index) => ({
    state,
    start:
      (parts.slice(0, index).reduce((sum, before) => sum + mastery[before], 0) / total) * LENGTH,
    length: (mastery[state] / total) * LENGTH,
  }))

  return (
    <div className="flex flex-col items-center gap-7 sm:flex-row sm:items-center sm:gap-8">
      <div aria-hidden className="relative size-48 shrink-0 sm:size-52">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90">
          <circle
            cx="60"
            cy="60"
            r={RADIUS}
            className="fill-none stroke-ink/[0.05]"
            strokeWidth="13"
          />
          {arcs.map(({ state, start, length }) => {
            const visible = Math.max(length - (parts.length > 1 ? GAP : 0), 0.5)
            return (
              <circle
                key={state}
                cx="60"
                cy="60"
                r={RADIUS}
                className={`fill-none ${MASTERY[state].stroke} transition-[stroke-dasharray,stroke-dashoffset] duration-[1200ms] ease-soft motion-reduce:transition-none`}
                strokeWidth="13"
                strokeDasharray={`${drawn ? visible : 0} ${LENGTH}`}
                strokeDashoffset={drawn ? -start : 0}
              />
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-5xl leading-none font-semibold tracking-[-0.03em] tabular-nums">
            {shownLearned}
            <span className="ml-1 text-2xl text-ink-soft">%</span>
          </span>
          <span className="mt-1.5 font-hand text-xl leading-none text-leaf-deep">learned</span>
        </div>
      </div>

      <ul className="flex w-full flex-col gap-3.5">
        {MASTERY_ORDER.map((state) => {
          const share = total > 0 ? Math.round((mastery[state] / total) * 100) : 0
          return (
            <li key={state} title={MASTERY[state].hint}>
              <span className="flex items-baseline gap-2 text-sm">
                <span
                  aria-hidden
                  className={`size-2.5 shrink-0 rounded-full ${MASTERY[state].dot}`}
                />
                <span className="font-medium">{MASTERY[state].label}</span>
                <span className="ml-auto flex items-baseline gap-1.5">
                  <span aria-hidden className="text-base font-semibold tabular-nums">
                    {mastery[state].toLocaleString('en-GB')}
                  </span>
                  <span className="sr-only">{countLabel(mastery[state])},</span>
                  <span className="w-9 text-right text-xs text-ink-soft tabular-nums">
                    {share}%
                  </span>
                </span>
              </span>
              <span
                aria-hidden
                className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-ink/[0.06]"
              >
                <span
                  className={`block h-full rounded-full ${MASTERY[state].dot} transition-[width] duration-[1200ms] ease-soft motion-reduce:transition-none`}
                  style={{ width: drawn ? `${share}%` : 0 }}
                />
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
