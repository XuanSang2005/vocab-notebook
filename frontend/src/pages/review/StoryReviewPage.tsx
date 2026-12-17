import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AGENT_CONNECTED } from '../../api/agent.ts'
import type { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { PeekingMascot } from '../../components/PeekingMascot.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'
import { pickStoryWords, storyFor, STORY_WORDS } from './story.ts'
import { Sheet, StorySheet } from './StorySheet.tsx'

/**
 * Review with a short story, at /app/review/story: Penny writes a passage of about 80 words
 * that uses 4 to 6 of the words due now, each once, and the learner types the missing words.
 * Meeting words in context sticks better than isolated sentences, and one passage reviews
 * several words at once.
 *
 * Each gap is saved as one answer (`story-blank`), so spaced repetition schedules the words
 * as after any review. The comprehension questions after it are only for the learner.
 *
 * Without Penny (no AI key, busy, a story she could not write) the page says so and offers
 * the usual review, as the review page does when she cannot write a question.
 */
export function StoryReviewPage() {
  usePageTitle('Review with a story')
  // "Another story" asks for the words due again: the last ones were just rescheduled.
  const [round, setRound] = useState(0)
  const dueLoad = useLoad(`story-due:${round}`, () => reviewsApi.due())
  const wordsLoad = useLoad('words', () => wordsApi.list())
  const error = dueLoad.error ?? wordsLoad.error

  let content: ReactNode
  if (error) {
    content = (
      <FailedState
        message={error.message}
        onRetry={() => {
          if (dueLoad.error) dueLoad.reload()
          if (wordsLoad.error) wordsLoad.reload()
        }}
      />
    )
  } else if (dueLoad.data === undefined || wordsLoad.data === undefined) {
    content = (
      <Sheet>
        <p role="status" className="sr-only">
          Loading your words…
        </p>
        <PassageSkeleton />
      </Sheet>
    )
  } else if (!AGENT_CONNECTED) {
    content = (
      <Notice title="Penny isn’t connected">
        <p className="mt-3 text-ink/80">
          Stories are written by Penny, and she is not set up on this server. Your words are waiting
          in the usual review.
        </p>
        <UsualReview className={`${primaryButton} mt-7 min-h-11`} />
      </Notice>
    )
  } else {
    const words = pickStoryWords(dueLoad.data)
    const due = dueLoad.data.length
    content = words ? (
      <StoryRound
        key={`${round}:${words.map((word) => word.id).join(',')}`}
        words={words}
        pool={wordsLoad.data}
        onAnother={() => setRound((count) => count + 1)}
      />
    ) : (
      <Notice title={`A story needs at least ${STORY_WORDS.min} words`}>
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
      <h1 className="sr-only">Review with a story</h1>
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

interface StoryRoundProps {
  words: Word[]
  /** Every word of the notebook, for marking typed answers (see `gradeBlank`). */
  pool: Word[]
  onAnother: () => void
}

/** One story: asked of Penny, then shown to fill in. Waiting and failing are shown here. */
function StoryRound({ words, pool, onAnother }: StoryRoundProps) {
  const storyLoad = useLoad(`story:${words.map((word) => word.id).join(',')}`, () =>
    storyFor(words),
  )

  if (storyLoad.error) {
    const error = storyLoad.error
    return (
      <Notice title={failureTitle(error)} alert>
        <p className="mt-3 wrap-anywhere text-[#b3261e]">{error.message}</p>
        <p className="mt-2 text-ink/80">You can review these words the usual way instead.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          {/* Over the daily limit (429), trying again today cannot help. */}
          {error.status !== 429 && (
            <button
              type="button"
              // A deleted word: ask for the words due again rather than for the same story.
              onClick={error.status === 404 ? onAnother : storyLoad.reload}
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

  if (storyLoad.data === undefined) {
    return (
      <Sheet>
        <p role="status" className="font-hand text-xl leading-none text-grape">
          Penny is writing your story…
        </p>
        <p className="mt-3 text-sm text-ink/70">
          A short passage with {words.length} of the words due today. It takes a few seconds.
        </p>
        <PassageSkeleton />
      </Sheet>
    )
  }

  return <StorySheet story={storyLoad.data} words={words} pool={pool} onAnother={onAnother} />
}

/** What a failed story request is called, from its status. */
function failureTitle(error: ApiError): string {
  switch (error.status) {
    case 429:
      return 'Penny is resting until tomorrow'
    case 503:
      return 'Penny can’t write a story right now'
    case 502:
      return 'Penny couldn’t write a good story this time'
    case 422:
      return 'Penny won’t write a story with these words'
    case 404:
      return 'One of these words is gone'
    default:
      return 'The story didn’t arrive'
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

/** A sheet that explains why there is no story, with what to do instead. */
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
          a story review
        </p>
        <h2 className="mt-3 font-display text-2xl tracking-tight sm:text-3xl">{title}</h2>
        {children}
      </section>
    </Sheet>
  )
}

/** Lines in the shape of a paragraph, while the story is on its way. Hidden from screen readers. */
function PassageSkeleton() {
  return (
    <div aria-hidden className="mt-6 flex flex-col gap-3">
      {['w-full', 'w-11/12', 'w-full', 'w-10/12', 'w-full', 'w-2/3'].map((width, index) => (
        <div key={index} className={`h-5 ${width} animate-pulse rounded-full bg-ink/10`} />
      ))}
    </div>
  )
}
