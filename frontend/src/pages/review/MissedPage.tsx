import { Link, useSearchParams } from 'react-router'
import { reviewsApi } from '../../api/reviews.ts'
import { useLoad } from '../../api/useLoad.ts'
import { primaryButton } from '../../components/styles.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { timeAgo, type MissedWord, type ReviewStateName } from '../../types/review.ts'
import { ConfusionsSection } from './ConfusionsSection.tsx'

/** The periods the page offers, in days. The first is the default. */
const PERIODS = [7, 30] as const

/** What a word's state says about it now, beside its misses. */
const STANDING: Record<ReviewStateName, string> = {
  new: 'not learned yet',
  learning: 'still learning',
  relearning: 'learning again',
  review: 'learned since',
}

/**
 * The words answered wrongly lately, at /app/review/missed: the most missed first, each with
 * how many times, when last and where it stands now, and a way to review them all. The last
 * 7 days, or the last 30 (`?days=30`). From GET /api/reviews/missed.
 *
 * Under them, the pairs of words the learner mixes up, when there are any (ConfusionsSection).
 */
export function MissedPage() {
  usePageTitle('Missed words')
  const [params, setParams] = useSearchParams()
  const asked = Number(params.get('days'))
  const days = (PERIODS as readonly number[]).includes(asked) ? asked : PERIODS[0]
  const {
    data: missed,
    error,
    reload,
  } = useLoad(`missed-page:${days}`, () => reviewsApi.missed({ days }))

  let content
  if (error) {
    content = (
      <FailedState
        title="Your missed words did not load"
        message={error.message}
        onRetry={reload}
      />
    )
  } else if (missed === undefined) {
    content = (
      <>
        <p role="status" className="sr-only">
          Loading your missed words…
        </p>
        <div aria-hidden className="flex flex-col gap-3">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-16 animate-pulse rounded-2xl bg-ink/5" />
          ))}
        </div>
      </>
    )
  } else if (missed.length === 0) {
    content = (
      <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
        <h2 className="font-display text-2xl tracking-tight">No missed words</h2>
        <p className="mt-2 text-ink-soft">
          You answered every word right in the last {days} days. Words you miss in a review will
          show up here.
        </p>
      </section>
    )
  } else {
    content = <MissedList missed={missed} days={days} />
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header className="flex flex-col items-center text-center">
        <p className="-rotate-2 font-hand text-2xl leading-none text-grape">to look at again</p>
        <h1 className="mt-2 font-display text-4xl leading-[1.05] font-[380] tracking-[-0.03em] sm:text-5xl">
          Missed words
        </h1>
      </header>

      <div role="group" aria-label="Period" className="flex justify-center gap-2">
        {PERIODS.map((period) => (
          <button
            key={period}
            type="button"
            aria-pressed={period === days}
            onClick={() => setParams(period === PERIODS[0] ? {} : { days: String(period) })}
            className={`min-h-11 rounded-full px-4 text-sm font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${period === days ? 'bg-grape text-white' : 'bg-white text-ink-soft ring-1 ring-ink/10 hover:text-grape hover:ring-grape/50'}`}
          >
            Last {period} days
          </button>
        ))}
      </div>

      {content}

      <ConfusionsSection />
    </div>
  )
}

/** The missed words, and the button that reviews them. */
function MissedList({ missed, days }: { missed: MissedWord[]; days: number }) {
  return (
    <section
      aria-labelledby="missed-count"
      className="rounded-[1.75rem] bg-white/85 p-5 shadow-[0_18px_40px_-32px_rgba(50,44,82,0.45)] ring-1 ring-ink/10 sm:p-7"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="missed-count" className="font-display text-xl tracking-tight">
          {countLabel(missed.length)} missed
        </h2>
        <Link to={paths.reviewMissed(days)} className={`${primaryButton} min-h-11`}>
          Review {missed.length === 1 ? 'it' : missed.length > 20 ? 'the top 20' : 'them'}
        </Link>
      </div>
      <ol className="-my-1 flex flex-col divide-y divide-ink/5">
        {missed.map(({ word, review, misses, lastMissedAt }) => (
          <li key={word.id}>
            <Link
              to={paths.word(word.id)}
              className="group -mx-3 grid min-h-11 grid-cols-1 items-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2.5 transition-colors duration-200 hover:bg-lilac/40 focus-visible:outline-2 focus-visible:outline-grape sm:grid-cols-[1fr_auto]"
            >
              <span className="min-w-0">
                <span className="block font-medium wrap-anywhere group-hover:text-grape">
                  {word.term}
                </span>
                <span className="block truncate text-sm text-ink-soft">{word.meaning}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2 text-xs sm:justify-end">
                <span className="rounded-full bg-rose/70 px-2.5 py-1 whitespace-nowrap text-blush-deep">
                  missed {misses === 1 ? 'once' : `${misses} times`} · {timeAgo(lastMissedAt)}
                </span>
                <span className="whitespace-nowrap text-ink-soft">{STANDING[review.state]}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
