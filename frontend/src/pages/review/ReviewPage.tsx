import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { AGENT_CONNECTED } from '../../api/agent.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { PeekingMascot } from '../../components/PeekingMascot.tsx'
import { StoryReviewLink } from '../../components/StoryReviewLink.tsx'
import { TalkReviewLink } from '../../components/TalkReviewLink.tsx'
import { primaryButton } from '../../components/styles.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { REVIEW_LIMITS, type DueItem, type ReviewResult } from '../../types/review.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { CaughtUp } from './CaughtUp.tsx'
import {
  deliver,
  markSent,
  nextBatch,
  recordAnswer,
  SEND_EVERY,
  withComebacks,
  withDeliveries,
  type RecordedAnswer,
} from './progress.ts'
import { itemKey, levelOf, pendingItems, planQuiz, settlePending, type Level } from './plan.ts'
import { forgetPrepared, PREPARE_AT_ONCE, preparedFor, written } from './prepared.ts'
import { dropKeptReview, keepReview, keptReview } from './resume.ts'
import { Progress } from './Progress.tsx'
import { sheetFrame, type Outcome } from './QuestionCard.tsx'
import { availableKinds, isWrittenKind, retryQuestion, shuffle, type LocalKind } from './quiz.ts'
import { ReviewCard } from './ReviewCard.tsx'
import {
  answer,
  dayLabel,
  deckCounts,
  dueDeck,
  parseMissedDays,
  parseScope,
  scopeParam,
  pickForPractice,
  startSession,
  wordsInScope,
  type Scope,
  type Session,
} from './session.ts'
import { Summary } from './Summary.tsx'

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

/** Everything about one review in progress. Plain data, so it can be kept in the history entry. */
interface ReviewState {
  scopeKey: string
  /**
   * `due`: the words the server says are due. `practice`: picked at random, nothing being due.
   * `missed`: the words answered wrongly lately, the most missed first.
   */
  mode: 'due' | 'practice' | 'missed'
  /** The words this review started with; "Start again" asks them again. */
  deck: Word[]
  /** Of the deck, how many words were due again and how many new (`due` mode). */
  counts: { due: number; fresh: number }
  /** How many words a practice round could have picked from, or how many were missed. */
  available: number
  /** For a review of missed words: how many days back. */
  missedDays?: number
  /** The words of the round on screen (the deck, or the missed words when practising them). */
  round: Word[]
  /**
   * Word id → how far along the word is, which decides its kind of question (see `planQuiz`).
   * Missing in a review kept before levels were: its words count as new.
   */
  levels?: Record<string, Level>
  session: Session
  /** Counts every answer and restart (see the `key` of the question card). */
  moves: number
  /** Every answer given, oldest first, each marked once it is sent to the server. */
  answers: RecordedAnswer[]
  /** Word id → when the server will ask it again, from its answers to the saved answers. */
  results: Record<string, ReviewResult>
}

/** The review kept in the history entry, if it belongs to this scope; null when there is none. */
function storedReview(state: unknown, scopeKey: string): ReviewState | null {
  const saved = (state as { review?: ReviewState } | null)?.review
  // A review kept before answers were saved has no `answers`: start a fresh one.
  if (!saved || saved.scopeKey !== scopeKey || !Array.isArray(saved.answers)) return null
  return saved
}

/**
 * The review to take up again: the one in the history entry (Back, reload), finished or not,
 * or else the unfinished one this tab kept for the scope (the page opened afresh, after
 * leaving a review part-way). A finished review is not taken up from the tab: the learner
 * coming back from elsewhere starts a new one.
 */
function reviewToResume(state: unknown, scopeKey: string): ReviewState | null {
  const inHistory = storedReview(state, scopeKey)
  if (inHistory) return inHistory
  const kept = storedReview({ review: keptReview(scopeKey) }, scopeKey)
  return kept && Array.isArray(kept.session?.queue) && kept.session.queue.length > 0 ? kept : null
}

/** Whether every word the review shows or links to still exists. */
function wordsStillThere(review: ReviewState, pool: Word[]): boolean {
  const ids = new Set(pool.map((word) => word.id))
  return [...review.deck, ...review.round, ...review.session.missed].every((word) =>
    ids.has(word.id),
  )
}

/**
 * The questions about `words`, in a new random order. Those Penny wrote ahead of the review
 * (see prepared.ts) are used as they are.
 */
function quizFor(
  words: Word[],
  levels: Record<string, Level>,
  pool: Word[],
  kinds: readonly LocalKind[],
) {
  return planQuiz(shuffle(words), levels, pool, {
    kinds,
    ai: AGENT_CONNECTED,
    prepared: preparedFor,
  })
}

/** A new review of `deck`. */
function newReview(
  scopeKey: string,
  mode: ReviewState['mode'],
  deck: Word[],
  levels: Record<string, Level>,
  pool: Word[],
  kinds: readonly LocalKind[],
  extra: Pick<ReviewState, 'counts' | 'available'>,
): ReviewState {
  return {
    scopeKey,
    mode,
    deck,
    round: deck,
    levels,
    session: startSession(quizFor(deck, levels, pool, kinds)),
    moves: 0,
    answers: [],
    results: {},
    ...extra,
  }
}

/**
 * One review in progress: the progress line, the question on screen and, at the end, the
 * summary. With nothing due, the "all caught up" card instead, until a practice round starts.
 */
function ReviewSession({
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
  const location = useLocation()
  const navigate = useNavigate()
  const [kinds] = useState(() => availableKinds())
  const [review, setReview] = useState<ReviewState | null>(() => {
    const saved = reviewToResume(location.state, scopeKey)
    if (saved && wordsStillThere(saved, pool)) {
      // Correct the history entry with what this tab knows happened since it was kept.
      return {
        ...saved,
        answers: withDeliveries(saved.answers),
        results: withComebacks(
          saved.results ?? {},
          saved.deck.map((word) => word.id),
        ),
      }
    }
    if (due.length === 0) return null
    const deck = due.map((item) => item.word)
    const levels = Object.fromEntries(due.map((item) => [item.word.id, levelOf(item.review.state)]))
    if (missedDays) {
      return {
        ...newReview(scopeKey, 'missed', deck, levels, pool, kinds, {
          counts: deckCounts(due),
          available: missedTotal,
        }),
        missedDays,
      }
    }
    return newReview(scopeKey, 'due', deck, levels, pool, kinds, {
      counts: deckCounts(due),
      available: deck.length,
    })
  })
  /** How many requests are on their way. */
  const [sending, setSending] = useState(0)
  const [saveFailed, setSaveFailed] = useState(false)

  // The latest review, read by the code that runs after a request returns or as the page is
  // closed. Changed only through `commit`, which keeps it and the state the same.
  const latest = useRef(review)
  const commit = useCallback((next: ReviewState | null) => {
    latest.current = next
    setReview(next)
  }, [])

  /**
   * Sends the answers not sent yet. They are marked sent as the request leaves, so neither
   * a second call nor a reload sends them again; a failed request marks them unsent again.
   * `now` is for the page being closed (see `deliver`).
   */
  const flush = useCallback(
    ({ now = false }: { now?: boolean } = {}) => {
      for (;;) {
        const current = latest.current
        if (!current) return
        const batch = nextBatch(current.answers)
        if (batch.length === 0) return

        commit({ ...current, answers: markSent(current.answers, batch) })
        setSaveFailed(false)
        setSending((count) => count + 1)

        deliver(batch, { now }).then(
          (results) => {
            const after = latest.current
            if (after) {
              const byWord = Object.fromEntries(results.map((result) => [result.wordId, result]))
              commit({
                ...after,
                answers: withDeliveries(after.answers),
                results: { ...after.results, ...byWord },
              })
            }
            setSending((count) => count - 1)
          },
          () => {
            const after = latest.current
            if (after) commit({ ...after, answers: withDeliveries(after.answers) })
            setSaveFailed(true)
            setSending((count) => count - 1)
          },
        )
      }
    },
    [commit],
  )

  // Keep the review in this page's history entry, so Back from a word's page (or a reload)
  // finds it as it was. Replacing the entry adds no step to the history. Keep it for the tab
  // too while it is unfinished, so opening the page afresh carries on with it (see resume.ts).
  const { pathname, search } = location
  useEffect(() => {
    if (!review) return
    navigate({ pathname, search }, { replace: true, state: { review } })
    if (review.session.queue.length > 0) keepReview(scopeKey, review)
    else dropKeptReview(scopeKey)
  }, [review, navigate, pathname, search, scopeKey])

  // Answers left unsent by an earlier visit (a failed request) go now. Leaving the page
  // within the app sends what is left; this tab remembers it was sent, for when Back
  // brings the review back.
  useEffect(() => {
    flush()
    return () => flush()
  }, [flush])

  // Closing or reloading the tab: send what is left, and write down at once, in the history
  // entry, that it was sent, so the reloaded page does not send it again.
  useEffect(() => {
    function leave() {
      flush({ now: true })
      const now = latest.current
      if (now) {
        navigate({ pathname, search }, { replace: true, state: { review: now } })
        if (now.session.queue.length > 0) keepReview(scopeKey, now)
      }
    }
    window.addEventListener('pagehide', leave)
    return () => window.removeEventListener('pagehide', leave)
  }, [flush, navigate, pathname, search, scopeKey])

  // A review kept in the history entry, dropped because one of its words was deleted, may
  // still hold answers about the other words: save them (the server drops the deleted one's).
  const [dropped] = useState(() => {
    const saved = reviewToResume(location.state, scopeKey)
    return saved && !wordsStillThere(saved, pool) ? saved : null
  })
  useEffect(() => {
    if (!dropped) return
    const batch = nextBatch(withDeliveries(dropped.answers))
    if (batch.length > 0) deliver(batch).catch(() => undefined)
  }, [dropped])

  // The questions that are pending, a few at a time: those Penny started writing before the
  // page opened are waited for, the others asked for (see prepared.ts). Each one she writes
  // takes its place in the queue; one she cannot write becomes a question of the app's own.
  // A question already waited for is not waited for again.
  const asking = useRef(new Set<string>())
  const queue = review?.session.queue
  useEffect(() => {
    if (!queue) return
    const items = pendingItems(queue).filter(
      (item) => !asking.current.has(itemKey(item.word.id, item.kind)),
    )
    for (let start = 0; start < items.length; start += PREPARE_AT_ONCE) {
      const chunk = items.slice(start, start + PREPARE_AT_ONCE)
      const keys = chunk.map((item) => itemKey(item.word.id, item.kind))
      for (const key of keys) asking.current.add(key)

      void written(chunk).then((done) => {
        for (const key of keys) asking.current.delete(key)
        const now = latest.current
        if (!now) return
        const settled = settlePending(now.session.queue, chunk, done, pool)
        commit({ ...now, session: { ...now.session, queue: settled } })
      })
    }
  }, [queue, pool, commit])

  if (!review) {
    return (
      <div className="relative mt-24 sm:mt-28">
        <PeekingMascot happy className="absolute right-8 bottom-full w-24 sm:right-12 sm:w-28" />
        <CaughtUp
          scope={scope}
          place={place}
          onPractise={() => {
            const deck = pickForPractice(candidates)
            // Nothing is due, so these words have been met before: ask them to be used.
            const levels = Object.fromEntries(deck.map((word) => [word.id, 'review' as const]))
            commit(
              newReview(scopeKey, 'practice', deck, levels, pool, kinds, {
                counts: { due: 0, fresh: 0 },
                available: candidates.length,
              }),
            )
          }}
        />
      </div>
    )
  }

  const { mode, deck, counts, available, session, moves } = review
  const current = session.queue.at(0)
  const done = session.total - session.queue.length
  const topicId = current?.word.topicId
  const topic = topicId ? topics.find((one) => one.id === topicId) : undefined
  const unsent = review.answers.filter((one) => !one.sent).length

  let intro: string
  if (mode === 'missed') {
    const days = dayLabel(review.missedDays ?? REVIEW_LIMITS.missedDaysDefault)
    const words =
      deck.length < available ? `${deck.length} of ${available}` : countLabel(deck.length)
    intro = `${label ? `${label}: ` : ''}Missed in the last ${days}: ${words}`
  } else if (mode === 'practice') {
    intro =
      deck.length < available
        ? `Practice: ${deck.length} of ${countLabel(available)} ${place}`
        : `Practice: ${countLabel(deck.length)} ${place}`
  } else {
    const parts =
      counts.due > 0
        ? [
            `${countLabel(counts.due)} due now`,
            ...(counts.fresh > 0 ? [`${counts.fresh} new`] : []),
          ]
        : [`${counts.fresh} new ${counts.fresh === 1 ? 'word' : 'words'}`]
    intro = `${label ? `${label}: ` : ''}${parts.join(' · ')}`
  }

  function goOn({ correct, typo, ms, answeredAt, chosenWordId }: Outcome) {
    const now = latest.current
    const asked = now?.session.queue.at(0)
    if (!now || !asked) return
    const next: ReviewState = {
      ...now,
      session: answer(now.session, correct, (question) =>
        retryQuestion(question, pool, Math.random, kinds),
      ),
      moves: now.moves + 1,
      answers: [
        ...now.answers,
        recordAnswer(asked.word.id, asked.kind, correct, ms, answeredAt, typo, chosenWordId),
      ],
    }
    commit(next)
    // A question Penny wrote is used once: the next review gets a new one.
    if (isWrittenKind(asked.kind)) forgetPrepared(asked.word.id, asked.kind)
    // A batch every few answers, everything at the end, and at once after a failure.
    const waiting = next.answers.filter((one) => !one.sent).length
    if (waiting >= SEND_EVERY || next.session.queue.length === 0 || saveFailed) flush()
  }

  function restart(words: Word[]) {
    const now = latest.current
    if (!now) return
    commit({
      ...now,
      round: words,
      session: startSession(quizFor(words, now.levels ?? {}, pool, kinds)),
      moves: now.moves + 1,
    })
  }

  return (
    <div className="flex flex-col">
      <Progress intro={intro} done={done} total={session.total} />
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
              onClick={() => flush()}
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
            onSkipPending={() => {
              const now = latest.current
              const asked = now?.session.queue.at(0)
              if (!now || asked?.kind !== 'pending') return
              const item = [{ word: asked.word, kind: asked.want }]
              const settled = settlePending(now.session.queue, item, null, pool)
              commit({ ...now, session: { ...now.session, queue: settled } })
            }}
          />
        ) : (
          <Summary
            total={session.total}
            missed={session.missed}
            round={review.round}
            comebacks={review.results}
            saving={sending > 0 || (unsent > 0 && !saveFailed)}
            onRestart={() => restart(deck)}
            onRetryMissed={() => restart(session.missed)}
            missedTopic={mode === 'missed' ? undefined : scopeParam(scope)}
          />
        )}
      </div>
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
