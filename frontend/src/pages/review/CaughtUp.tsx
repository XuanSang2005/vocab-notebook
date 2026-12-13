import { reviewsApi } from '../../api/reviews.ts'
import { useLoad } from '../../api/useLoad.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton } from '../../components/styles.ts'
import { timeUntil } from '../../types/review.ts'
import { MissedLink } from './MissedLink.tsx'
import { sheetFrame } from './QuestionCard.tsx'
import { scopeParam, type Scope } from './session.ts'

interface CaughtUpProps {
  scope: Scope
  /** Where the words are, for example "in Travel". */
  place: string
  /** Starts a practice round anyway. */
  onPractise: () => void
}

/**
 * Shown when no word is due and none is new: when the next one comes back, and a way to
 * practise anyway. The next time comes from GET /api/reviews/summary; while it loads, or if
 * it fails, the line is simply left out. The server counts topics, not "unsorted", so that
 * scope has no next time.
 */
export function CaughtUp({ scope, place, onPractise }: CaughtUpProps) {
  const summary = useLoad(`review-summary:${scope.kind === 'topic' ? scope.id : scope.kind}`, () =>
    scope.kind === 'unsorted'
      ? Promise.resolve(null)
      : reviewsApi.summary(scope.kind === 'topic' ? scope.id : undefined),
  )
  const nextDueAt = summary.data?.nextDueAt ?? null

  return (
    <NotePaper
      size="page"
      tone="bg-mint"
      className={`py-9 pr-5 sm:pr-8 md:py-12 md:pr-12 ${sheetFrame}`}
    >
      <p className="origin-left -rotate-2 font-hand text-2xl leading-none text-grape">
        all caught up!
      </p>
      <h2 className="mt-3 font-display text-2xl tracking-tight sm:text-3xl">
        Nothing to review right now
      </h2>
      <p className="mt-3 text-ink/80">
        Every word {place} is resting until its next review.
        {nextDueAt && <> Next review {timeUntil(nextDueAt)}.</>}
      </p>
      <button type="button" onClick={onPractise} className={`${primaryButton} mt-7 min-h-11`}>
        Practise anyway
      </button>
      <MissedLink topic={scopeParam(scope)} />
    </NotePaper>
  )
}
