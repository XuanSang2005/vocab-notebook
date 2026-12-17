import { Link, useSearchParams } from 'react-router'
import { reviewsApi } from '../../api/reviews.ts'
import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton } from '../../components/styles.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { REVIEW_LIMITS, type DueItem } from '../../types/review.ts'
import { sheetFrame } from './QuestionCard.tsx'
import { ReviewSession } from './ReviewSession.tsx'
import { dayLabel, dueDeck, parseMissedDays, parseScope, wordsInScope } from './session.ts'

/**
 * A test on the words due for review, at /app/review: up to 20 words the server says are due
 * (spaced repetition, FSRS), then words never reviewed. One question per word, of mixed kinds
 * (pick the meaning, type the word, true or false, fill in the blank, pick the word,
 * unscramble the letters, and type the word you hear where the browser can speak), each
 * marked right or wrong by the app. A word answered wrongly comes back, with another kind of
 * question, until it is answered right. /app/review?topic=<id> (or `unsorted`) tests one
 * topic only. When nothing is due, it says when the next word is, and offers a practice round.
 *
 * Every answer is saved on the server, which decides when the word comes back (see
 * progress.ts). The review in progress, answers included, is kept in the browser's history
 * entry, so going to a word's page and pressing Back, or reloading, returns to it.
 */
export function ReviewPage() {
  const [params] = useSearchParams()
  const topicParam = params.get('topic')
  const scope = parseScope(topicParam)
  const missedDays = parseMissedDays(params.get('missed'))
  // Which review this is: a different one starts from the beginning.
  const reviewKey = `${topicParam ?? ''}${missedDays ? `|missed:${missedDays}` : ''}`
  const wordsLoad = useLoad('words', () => wordsApi.list())
  const topicsLoad = useLoad('topics', () => topicsApi.list())
  const dueLoad = useLoad(`review-due:${reviewKey}`, () =>
    missedDays
      ? reviewsApi
          .missed({ days: missedDays, topic: topicParam ?? undefined })
          .then((missed) => missed.map(({ word, review }): DueItem => ({ word, review })))
      : scope.kind === 'topic'
        ? reviewsApi.due({ topic: scope.id })
        : // The server knows topics, not "unsorted": ask for more, and keep the unsorted ones.
          reviewsApi.due(scope.kind === 'unsorted' ? { limit: REVIEW_LIMITS.dueMax } : {}),
  )

  const words = wordsLoad.data
  const topics = topicsLoad.data
  const due = dueLoad.data
  const error = wordsLoad.error ?? topicsLoad.error ?? dueLoad.error
  const topic = scope.kind === 'topic' ? topics?.find((one) => one.id === scope.id) : undefined

  usePageTitle(topic ? `Review: ${topic.name}` : 'Review')

  // The topic the review was started from, or the list of missed words, to go back to. A
  // review of every word has none: the top bar already leads everywhere.
  const exit = missedDays
    ? { to: paths.missed, label: 'Back to missed words' }
    : scope.kind === 'all'
      ? null
      : scope.kind === 'unsorted'
        ? { to: paths.unsorted, label: 'Back to Unsorted' }
        : {
            to: paths.topic(scope.id),
            label: topic ? `Back to ${topic.name}` : 'Back to the topic',
          }
  const place =
    scope.kind === 'all'
      ? 'in your notebook'
      : scope.kind === 'unsorted'
        ? 'without a topic'
        : topic
          ? `in ${topic.name}`
          : 'in this topic'
  // Put before the counts of the words due, for example "Trips: 12 words due now".
  const label =
    scope.kind === 'all' ? null : scope.kind === 'unsorted' ? 'Unsorted' : (topic?.name ?? null)

  let content
  if (error) {
    content = (
      <FailedState
        message={error.message}
        onRetry={() => {
          if (wordsLoad.error) wordsLoad.reload()
          if (topicsLoad.error) topicsLoad.reload()
          if (dueLoad.error) dueLoad.reload()
        }}
      />
    )
  } else if (words === undefined || topics === undefined || due === undefined) {
    content = (
      <>
        <p role="status" className="sr-only">
          Loading your words…
        </p>
        <CardSkeleton />
      </>
    )
  } else {
    const inScope = wordsInScope(words, scope)

    if (inScope.length === 0) {
      content = (
        <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
          <h2 className="font-display text-2xl tracking-tight">Nothing to review yet</h2>
          <p className="mt-2 text-ink-soft">
            There are no words {place}. Add a few, then come back to test yourself.
          </p>
          <Link to={exit?.to ?? paths.notebook} className={`${primaryButton} mt-6 min-h-11`}>
            {exit?.label ?? 'Go to your topics'}
          </Link>
        </section>
      )
    } else if (missedDays && due.length === 0) {
      content = (
        <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
          <h2 className="font-display text-2xl tracking-tight">No missed words</h2>
          <p className="mt-2 text-ink-soft">
            You answered every word {place} right in the last {dayLabel(missedDays)}.
          </p>
          <Link to={paths.review} className={`${primaryButton} mt-6 min-h-11`}>
            Go to your review
          </Link>
        </section>
      )
    } else {
      content = (
        <ReviewSession
          // A different topic in the address is a different review: start from the beginning.
          key={reviewKey}
          scopeKey={reviewKey}
          missedDays={missedDays}
          scope={scope}
          due={dueDeck(due, scope)}
          missedTotal={due.length}
          candidates={inScope}
          pool={words}
          topics={topics}
          place={place}
          label={label}
        />
      )
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      {/* The top bar already says where we are. The heading stays for screen readers and
          for heading navigation. */}
      <h1 className="sr-only">Review</h1>

      {exit && (
        <Link
          to={exit.to}
          className="-mb-1 inline-flex min-h-11 items-center gap-2 self-start rounded-full pr-3 text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-4 fill-none stroke-current stroke-[1.75]"
          >
            <path d="M13 8H3M7 4L3 8l4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {exit.label}
        </Link>
      )}

      {content}
    </div>
  )
}

/** The outline of a card, shown while the words load. Hidden from screen readers. */
function CardSkeleton() {
  return (
    <div aria-hidden className="mt-36 sm:mt-40">
      <NotePaper size="page" className={`py-9 pr-5 sm:pr-8 md:py-12 md:pr-12 ${sheetFrame}`}>
        <div className="h-6 w-40 animate-pulse rounded-full bg-ink/10" />
        <div className="mt-5 h-14 w-2/3 animate-pulse rounded-2xl bg-ink/10" />
        <div className="mt-8 h-12 w-full animate-pulse rounded-2xl bg-ink/10" />
        <div className="mt-3 h-12 w-full animate-pulse rounded-2xl bg-ink/10" />
        <div className="mt-3 h-12 w-full animate-pulse rounded-2xl bg-ink/10" />
      </NotePaper>
    </div>
  )
}
