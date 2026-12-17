import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AGENT_CONNECTED } from '../../api/agent.ts'
import type { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { useLoad } from '../../api/useLoad.ts'
import { PeekingMascot } from '../../components/PeekingMascot.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'
import { Sheet } from './StorySheet.tsx'
import { pickTalkWords, talkFor, TALK_WORDS } from './talk.ts'
import { TalkSheet } from './TalkSheet.tsx'

/**
 * "Talk with Penny", at /app/review/talk: Penny asks a few short questions about the learner's
 * life, each to be answered with two or three of the words due now, and grades each answer
 * word by word. Most of the notebook is phrases and collocations, and answering a real
 * question is where they get used in sentences of the learner's own.
 *
 * Each word is saved as one answer (`talk-answer`), so spaced repetition schedules every word
 * as after any review.
 *
 * Without Penny (no AI key, busy, questions she could not write) the page says so and offers
 * the usual review, as the story page does.
 */
export function TalkReviewPage() {
  usePageTitle('Talk with Penny')
  // "Talk again" asks for the words due again: the last ones were just rescheduled.
  const [round, setRound] = useState(0)
  const dueLoad = useLoad(`talk-due:${round}`, () => reviewsApi.due())

  let content: ReactNode
  if (dueLoad.error) {
    content = <FailedState message={dueLoad.error.message} onRetry={dueLoad.reload} />
  } else if (dueLoad.data === undefined) {
    content = (
      <Sheet>
        <p role="status" className="sr-only">
          Loading your words…
        </p>
        <LinesSkeleton />
      </Sheet>
    )
  } else if (!AGENT_CONNECTED) {
    content = (
      <Notice title="Penny isn’t connected">
        <p className="mt-3 text-ink/80">
          Penny asks the questions and reads your answers, and she is not set up on this server.
          Your words are waiting in the usual review.
        </p>
        <UsualReview className={`${primaryButton} mt-7 min-h-11`} />
      </Notice>
    )
  } else {
    const words = pickTalkWords(dueLoad.data)
    const due = dueLoad.data.length
    content = words ? (
      <TalkRound
        key={`${round}:${words.map((word) => word.id).join(',')}`}
        words={words}
        onAnother={() => setRound((count) => count + 1)}
      />
    ) : (
      <Notice title={`A talk needs at least ${TALK_WORDS.min} words`}>
        <p className="mt-3 text-ink/80">
          {due === 0
            ? 'Nothing is due right now. Come back when more words are waiting.'
            : `You have ${due === 1 ? 'one word' : `${due} words`} to review right now. Review ${due === 1 ? 'it' : 'them'} the usual way, or come back when more are due.`}
        </p>
        {due > 0 ? (
          <UsualReview className={`${primaryButton} mt-7 min-h-11`} />
        ) : (
          <Link to={paths.notebook} className={`${primaryButton} mt-7 min-h-11`}>
            Go to your topics
          </Link>
        )}
      </Notice>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <h1 className="sr-only">Talk with Penny</h1>
      <Link
        to={paths.review}
        className="-mb-1 inline-flex min-h-11 items-center gap-2 self-start rounded-full pr-3 text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
      >
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="size-4 fill-none stroke-current stroke-[1.75]"
        >
          <path d="M13 8H3M7 4L3 8l4 4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Back to the usual review
      </Link>
      {/* The space above the sheet is the mascot's, as on the review page. */}
      <div className="relative mt-24 sm:mt-28">
        <PeekingMascot className="absolute right-8 bottom-full w-24 sm:right-12 sm:w-28" />
        {content}
      </div>
    </div>
  )
}

/** One talk: asked of Penny, then answered question by question. Waiting and failing are shown here. */
function TalkRound({ words, onAnother }: { words: Word[]; onAnother: () => void }) {
  const talkLoad = useLoad(`talk:${words.map((word) => word.id).join(',')}`, () => talkFor(words))

  if (talkLoad.error) {
    const error = talkLoad.error
    return (
      <Notice title={failureTitle(error)} alert>
        <p className="mt-3 wrap-anywhere text-[#b3261e]">{error.message}</p>
        <p className="mt-2 text-ink/80">You can review these words the usual way instead.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          {/* Over the daily limit (429), trying again today cannot help. */}
          {error.status !== 429 && (
            <button
              type="button"
              // A deleted word: ask for the words due again rather than for the same talk.
              onClick={error.status === 404 ? onAnother : talkLoad.reload}
              className={`${primaryButton} min-h-11`}
            >
              Try again
            </button>
          )}
          <UsualReview
            className={`${error.status === 429 ? primaryButton : quietButton} min-h-11`}
          />
        </div>
      </Notice>
    )
  }

  if (talkLoad.data === undefined) {
    return (
      <Sheet>
        <p role="status" className="font-hand text-xl leading-none text-grape">
          Penny is thinking of questions…
        </p>
        <p className="mt-3 text-sm text-ink/70">
          A few questions to answer with {words.length} of the words due today. It takes a few
          seconds.
        </p>
        <LinesSkeleton />
      </Sheet>
    )
  }

  return <TalkSheet talk={talkLoad.data} words={words} onAnother={onAnother} />
}

/** What a failed request for questions is called, from its status. */
function failureTitle(error: ApiError): string {
  switch (error.status) {
    case 429:
      return 'Penny is resting until tomorrow'
    case 503:
      return 'Penny can’t talk right now'
    case 502:
      return 'Penny couldn’t think of good questions this time'
    case 422:
      return 'Penny won’t talk about these words'
    case 404:
      return 'One of these words is gone'
    default:
      return 'The questions didn’t arrive'
  }
}

/** The link to the review of the same words, one question at a time. */
function UsualReview({ className }: { className: string }) {
  return (
    <Link to={paths.review} className={className}>
      Review the usual way
    </Link>
  )
}

/** A sheet that explains why there is no talk, with what to do instead. */
function Notice({
  title,
  children,
  alert = false,
}: {
  title: string
  children: ReactNode
  alert?: boolean
}) {
  return (
    <Sheet tone="bg-mint">
      <section role={alert ? 'alert' : undefined}>
        <p className="origin-left -rotate-2 font-hand text-2xl leading-none text-grape">
          talk with Penny
        </p>
        <h2 className="mt-3 font-display text-2xl tracking-tight sm:text-3xl">{title}</h2>
        {children}
      </section>
    </Sheet>
  )
}

/** Lines in the shape of a question and an answer box, while they load. Hidden from screen readers. */
function LinesSkeleton() {
  return (
    <div aria-hidden className="mt-6 flex flex-col gap-3">
      <div className="h-8 w-11/12 animate-pulse rounded-2xl bg-ink/10" />
      <div className="h-8 w-2/3 animate-pulse rounded-2xl bg-ink/10" />
      <div className="mt-4 h-24 w-full animate-pulse rounded-2xl bg-ink/10" />
    </div>
  )
}
