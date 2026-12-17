import { PeekingMascot } from '../../components/PeekingMascot.tsx'
import { StoryReviewLink } from '../../components/StoryReviewLink.tsx'
import { TalkReviewLink } from '../../components/TalkReviewLink.tsx'
import type { DueItem } from '../../types/review.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { CaughtUp } from './CaughtUp.tsx'
import { Progress } from './Progress.tsx'
import { ReviewCard } from './ReviewCard.tsx'
import { reviewIntro } from './reviewState.ts'
import { scopeParam, type Scope } from './session.ts'
import { Summary } from './Summary.tsx'
import { useReviewSession } from './useReviewSession.ts'

interface ReviewSessionProps {
  /** Which review this is (from the address), to tell a saved one apart. */
  scopeKey: string
  scope: Scope
  /** For a review of the words missed lately: how many days back. Null otherwise. */
  missedDays: number | null
  /** The words due now and the new ones, at most 20, as the server ranks them. */
  due: DueItem[]
  /** For a review of missed words: how many were missed in all (the review asks at most 20). */
  missedTotal: number
  /** Every word of the scope, for a practice round when nothing is due. */
  candidates: Word[]
  /** Every word in the notebook: the wrong answers of the questions are taken from it. */
  pool: Word[]
  topics: Topic[]
  /** Where the words are, for example "in Travel". */
  place: string
  /** The topic's name, put before the counts; null for every word. */
  label: string | null
}

/**
 * One review in progress: the progress line, the question on screen and, at the end, the
 * summary. With nothing due, the "all caught up" card instead, until a practice round starts.
 */
export function ReviewSession({
  scopeKey,
  scope,
  missedDays,
  due,
  missedTotal,
  candidates,
  pool,
  topics,
  place,
  label,
}: ReviewSessionProps) {
  const { review, sending, saveFailed, retrySave, goOn, restart, skipPending, practise } =
    useReviewSession({ scopeKey, missedDays, due, missedTotal, candidates, pool })

  if (!review) {
    return (
      <div className="relative mt-24 sm:mt-28">
        <PeekingMascot happy className="absolute right-8 bottom-full w-24 sm:right-12 sm:w-28" />
        <CaughtUp scope={scope} place={place} onPractise={practise} />
      </div>
    )
  }

  const { mode, deck, session, moves } = review
  const current = session.queue.at(0)
  const done = session.total - session.queue.length
  const topicId = current?.word.topicId
  const topic = topicId ? topics.find((one) => one.id === topicId) : undefined
  const unsent = review.answers.filter((one) => !one.sent).length

  return (
    <div className="flex flex-col">
      <Progress intro={reviewIntro(review, label, place)} done={done} total={session.total} />
      {/* Another way through the same words, offered before the first answer. */}
      {mode === 'due' && scope.kind === 'all' && done === 0 && (
        <div className="mt-4 flex flex-wrap gap-3">
          <StoryReviewLink due={deck.length} />
          <TalkReviewLink due={deck.length} />
        </div>
      )}

      {/* Quiet: the review goes on, and the answers are kept until they are saved. */}
      <div aria-live="polite">
        {saveFailed && unsent > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-ink-soft">
            Couldn’t save your progress.
            <button
              type="button"
              onClick={retrySave}
              className="min-h-11 rounded-full px-2 font-medium text-grape underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
            >
              Retry
            </button>
          </p>
        )}
      </div>

      {/* The space above the card is the mascot's: it peeks over the card's top edge. */}
      <div className="relative mt-24 sm:mt-28">
        <PeekingMascot
          happy={current === undefined}
          className="absolute right-8 bottom-full w-24 sm:right-12 sm:w-28"
        />
        {current ? (
          <ReviewCard
            key={moves}
            question={current}
            topic={topic}
            pool={pool}
            // Not on arrival at the page: the focus belongs at the top then.
            focusOnMount={moves > 0}
            lastCard={session.queue.length === 1}
            onNext={goOn}
            onSkipPending={skipPending}
          />
        ) : (
          <Summary
            total={session.total}
            missed={session.missed}
            round={review.round}
            comebacks={review.results}
            saving={sending || (unsent > 0 && !saveFailed)}
            onRestart={() => restart(deck)}
            onRetryMissed={() => restart(session.missed)}
            missedTopic={mode === 'missed' ? undefined : scopeParam(scope)}
          />
        )}
      </div>
    </div>
  )
}
