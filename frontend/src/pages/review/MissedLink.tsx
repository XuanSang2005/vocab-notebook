import { Link } from 'react-router'
import { reviewsApi } from '../../api/reviews.ts'
import { useLoad } from '../../api/useLoad.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { paths } from '../../routes.ts'
import { REVIEW_LIMITS } from '../../types/review.ts'

interface MissedLinkProps {
  /** The `topic` of the review: a topic's id, `unsorted`, or null for every word. */
  topic: string | null
  /** False while answers are still being saved: the count would not include them yet. */
  ready?: boolean
}

/**
 * A line that offers to review the words missed in the last week, with a link to the list of
 * them. Nothing while it loads, if it fails, or when no word was missed.
 */
export function MissedLink({ topic, ready = true }: MissedLinkProps) {
  const days = REVIEW_LIMITS.missedDaysDefault
  const missed = useLoad(`review-missed:${days}:${topic ?? ''}:${ready ? 'ready' : 'wait'}`, () =>
    ready ? reviewsApi.missed({ days, topic: topic ?? undefined }) : Promise.resolve(null),
  )
  const count = missed.data?.length ?? 0
  if (count === 0) return null

  const link =
    'inline-flex min-h-11 items-center rounded-full font-medium text-grape underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape'
  return (
    <p className="mt-5 flex flex-wrap items-center gap-x-3 text-ink/80">
      <span>
        You missed {countLabel(count)} in the last {days} days.
      </span>
      <Link to={paths.reviewMissed(days, topic ?? undefined)} className={link}>
        Review {count === 1 ? 'it' : 'them'}
      </Link>
      <Link to={paths.missed} className={link}>
        See the list
      </Link>
    </p>
  )
}
