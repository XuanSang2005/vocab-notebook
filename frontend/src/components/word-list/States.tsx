import { NotePaper } from '../NotePaper.tsx'
import { primaryButton, quietButton } from '../styles.ts'
import type { Filters } from './filters.ts'
import { CardGrid } from './CardGrid.tsx'
import { MASTERY_PHRASES } from './mastery.ts'

/** How many placeholder cards to draw: two rows on a wide screen. */
const SKELETON_CARDS = [0, 1, 2, 3, 4, 5]

/** A grey bar standing in for a line of text that has not loaded yet. `className` sets its size. */
function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse bg-ink/10 ${className}`} />
}

/**
 * Shown while the words load: the outline of the toolbar and of a few cards, so the page
 * does not jump when the real ones arrive. Hidden from screen readers; the page's status
 * line says "Loading your words…" for them.
 */
export function LoadingState() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Bar className="h-12 rounded-2xl" />
        <div className="flex gap-2">
          <Bar className="h-11 w-20 rounded-full" />
          <Bar className="h-11 w-28 rounded-full" />
          <Bar className="h-11 w-24 rounded-full" />
        </div>
      </div>
      <CardGrid>
        {SKELETON_CARDS.map((card) => (
          <li key={card}>
            <NotePaper className="py-5 pr-5 ring-1 ring-ink/5">
              <Bar className="h-7 w-2/3 rounded-full" />
              <Bar className="mt-4 h-4 w-full rounded-full" />
              <Bar className="mt-2 h-4 w-4/5 rounded-full" />
              <Bar className="mt-8 h-6 w-20 rounded-full" />
            </NotePaper>
          </li>
        ))}
      </CardGrid>
    </div>
  )
}

interface FailedStateProps {
  /** What did not load, as a heading. */
  title?: string
  /** Why the load failed, in words the user can read. */
  message: string
  onRetry: () => void
}

/** Shown when the words could not be loaded. `role="alert"` makes screen readers say it at once. */
export function FailedState({
  title = 'Your words did not load',
  message,
  onRetry,
}: FailedStateProps) {
  return (
    <section
      role="alert"
      className="mx-auto w-full max-w-md rounded-3xl bg-white px-6 py-8 text-center ring-1 ring-ink/10"
    >
      <h2 className="font-display text-2xl tracking-tight">{title}</h2>
      <p className="mt-2 wrap-anywhere text-[#b3261e]">{message}</p>
      <button type="button" onClick={onRetry} className={`${primaryButton} mt-6 min-h-11`}>
        Try again
      </button>
    </section>
  )
}

/** Says in one sentence which filters left the list empty. */
function describeFilters({ query, tag, mastery }: Filters): string {
  const search = query.trim()
  const level = mastery === null ? null : MASTERY_PHRASES[mastery]
  const tagged = tag === null ? '' : ` tagged #${tag}`

  if (search !== '' && level !== null) return `Nothing matches “${search}” among ${level}${tagged}.`
  if (search !== '' && tag !== null) return `Nothing matches “${search}” in #${tag}.`
  if (search !== '') return `Nothing matches “${search}”.`
  if (level !== null) return tag === null ? `No ${level} here.` : `No ${level} are${tagged}.`
  return `No words are tagged #${tag}.`
}

interface NoMatchesProps {
  filters: Filters
  onClear: () => void
}

/** Shown when the notebook has words but the search, tag and level hide all of them. */
export function NoMatches({ filters, onClear }: NoMatchesProps) {
  return (
    <section className="rounded-3xl border border-dashed border-ink/25 px-6 py-10 text-center">
      <h2 className="font-display text-2xl tracking-tight">No words match</h2>
      <p className="mt-2 wrap-anywhere text-ink-soft">{describeFilters(filters)}</p>
      <button type="button" onClick={onClear} className={`${quietButton} mt-6 min-h-11`}>
        Clear filters
      </button>
    </section>
  )
}
