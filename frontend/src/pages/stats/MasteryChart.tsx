import { countLabel } from '../../components/word-list/filters.ts'
import type { ProgressStats } from '../../types/progress.ts'
import { MASTERY, MASTERY_ORDER } from './stats.ts'

/**
 * Where the words stand in spaced repetition: one bar split by state (new, learning,
 * relearning, learned), with a legend that gives each count. The bar is only a picture; the
 * legend says the same in words.
 */
export function MasteryChart({ mastery }: { mastery: ProgressStats['mastery'] }) {
  const total = MASTERY_ORDER.reduce((sum, state) => sum + mastery[state], 0)

  return (
    <div>
      <div aria-hidden className="flex h-4 gap-0.5 overflow-hidden rounded-full bg-ink/5">
        {MASTERY_ORDER.filter((state) => mastery[state] > 0).map((state) => (
          <span
            key={state}
            className={`${MASTERY[state].tone} h-full`}
            style={{ width: `${(mastery[state] / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {MASTERY_ORDER.map((state) => {
          const share = total > 0 ? Math.round((mastery[state] / total) * 100) : 0
          return (
            <li key={state} className="flex items-start gap-2.5">
              <span
                aria-hidden
                className={`mt-1 size-3 shrink-0 rounded-full ring-1 ring-ink/15 ${MASTERY[state].tone}`}
              />
              <span className="min-w-0">
                <span className="font-medium">{MASTERY[state].label}</span>{' '}
                <span className="text-ink-soft">
                  {countLabel(mastery[state])} ({share}%)
                </span>
                <span className="block text-xs text-ink-soft">{MASTERY[state].hint}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
