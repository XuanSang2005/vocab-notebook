import { Link } from 'react-router'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { paths } from '../../routes.ts'
import type { Filters } from './filters.ts'
import { WordGrid } from './WordCard.tsx'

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
      <WordGrid>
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
      </WordGrid>
    </div>
  )
}

interface FailedStateProps {
  /** Why the load failed, in words the user can read. */
  message: string
  onRetry: () => void
}

/** Shown when the words could not be loaded. `role="alert"` makes screen readers say it at once. */
export function FailedState({ message, onRetry }: FailedStateProps) {
  return (
    <section
      role="alert"
      className="mx-auto w-full max-w-md rounded-3xl bg-white px-6 py-8 text-center ring-1 ring-ink/10"
    >
      <h2 className="font-display text-2xl tracking-tight">Your words did not load</h2>
      <p className="mt-2 wrap-anywhere text-[#b3261e]">{message}</p>
      <button type="button" onClick={onRetry} className={`${primaryButton} mt-6 min-h-11`}>
        Try again
      </button>
    </section>
  )
}

/** Shown when the notebook has no words at all: an empty first page that invites one. */
export function EmptyNotebook() {
  return (
    <NotePaper
      size="page"
      tone="bg-butter"
      className="mx-auto w-full max-w-2xl py-10 pr-6 shadow-[0_24px_44px_-28px_rgba(109,92,232,0.5)] sm:py-14 sm:pr-12"
    >
      <p className="origin-left -rotate-2 font-hand text-3xl text-grape">page one</p>
      <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">No words yet</h2>
      <p className="mt-3 max-w-md text-ink/80">
        When you meet a word worth keeping, write it down here with what it means. It will be
        waiting the next time you need it.
      </p>
      <Link to={paths.newWord} className={`${primaryButton} mt-6 min-h-11`}>
        Add your first word
      </Link>
    </NotePaper>
  )
}

/** Says in one sentence which filters left the list empty. */
function describeFilters({ query, tag }: Filters): string {
  const search = query.trim()
  if (search !== '' && tag !== null) return `Nothing matches “${search}” in #${tag}.`
  if (search !== '') return `Nothing matches “${search}”.`
  return `No words are tagged #${tag}.`
}

interface NoMatchesProps {
  filters: Filters
  onClear: () => void
}

/** Shown when the notebook has words but the search and tag hide all of them. */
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
