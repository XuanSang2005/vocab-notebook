import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { reviewsApi } from '../../api/reviews.ts'
import { useLoad } from '../../api/useLoad.ts'
import { StoryReviewLink } from '../../components/StoryReviewLink.tsx'
import { TalkReviewLink } from '../../components/TalkReviewLink.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { paths } from '../../routes.ts'
import { timeUntil } from '../../types/review.ts'

/**
 * "Due today": how many words spaced repetition brings back today and how many were never
 * reviewed, with a link to review them; or, when there is nothing to review, when the next
 * word comes back. From GET /api/reviews/summary. Loading and a failed load stay small and
 * quiet, so the home page never depends on it. Shows nothing for a notebook with no words.
 */
export function DueToday() {
  const summary = useLoad('review-summary', () => reviewsApi.summary())
  const data = summary.data

  if (summary.error) {
    return (
      <Panel>
        <p className="mt-2 text-sm text-ink-soft">Today’s reviews did not load.</p>
        <button
          type="button"
          onClick={summary.reload}
          className={`${quietButton} mt-3 min-h-11 px-4 py-2 text-sm`}
        >
          Retry
        </button>
      </Panel>
    )
  }

  if (!data) {
    return (
      <Panel busy>
        <div aria-hidden className="mt-3 h-8 w-40 animate-pulse rounded-xl bg-ink/10" />
        <div aria-hidden className="mt-3 h-11 w-32 animate-pulse rounded-full bg-ink/10" />
        <span className="sr-only">Loading…</span>
      </Panel>
    )
  }

  const { dueNow, dueToday, newCount, reviewedToday, nextDueAt } = data
  const next = nextDueAt ? `Next review ${timeUntil(nextDueAt)}.` : null

  // Something can be reviewed now: the review page starts with these.
  if (dueNow + newCount > 0) {
    return (
      <Panel>
        <p className="mt-2 font-display text-2xl leading-tight tracking-tight">
          {dueToday > 0 ? `${countLabel(dueToday)} due today` : `${countLabel(newCount)} to learn`}
        </p>
        {dueToday > 0 && newCount > 0 && (
          <p className="mt-1 text-sm text-ink-soft">{newCount} new</p>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to={paths.review} className={`${primaryButton} min-h-11`}>
            Review now
          </Link>
          <StoryReviewLink due={dueNow + newCount} />
          <TalkReviewLink due={dueNow + newCount} />
        </div>
      </Panel>
    )
  }

  // Nothing at all to review: a notebook without words. The page says so elsewhere.
  if (dueToday === 0 && next === null) return null

  return (
    <Panel>
      <p className="mt-2 font-display text-2xl leading-tight tracking-tight">
        {dueToday > 0 ? `${countLabel(dueToday)} due later today` : 'All caught up'}
      </p>
      <p className="mt-1 text-sm text-ink-soft">
        {next}
        {reviewedToday > 0 && (
          <>
            {next && ' '}
            {countLabel(reviewedToday)} reviewed today.
          </>
        )}
      </p>
    </Panel>
  )
}

/** The frame of the panel, with its title. `busy` while the counts load. */
function Panel({ children, busy = false }: { children: ReactNode; busy?: boolean }) {
  return (
    <section
      aria-labelledby="due-today-title"
      aria-busy={busy || undefined}
      className="rounded-3xl bg-white/70 p-5 ring-1 ring-ink/10"
    >
      <h2 id="due-today-title" className="font-hand text-2xl leading-none text-grape">
        due today
      </h2>
      {children}
    </section>
  )
}
