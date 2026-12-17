import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { DueItem } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { itemKey, pendingItems, settlePending } from './plan.ts'
import { forgetPrepared, PREPARE_AT_ONCE, written } from './prepared.ts'
import {
  deliver,
  markSent,
  nextBatch,
  recordAnswer,
  SEND_EVERY,
  withDeliveries,
} from './progress.ts'
import type { Outcome } from './QuestionCard.tsx'
import { availableKinds, isWrittenKind, retryQuestion } from './quiz.ts'
import { dropKeptReview, keepReview } from './resume.ts'
import {
  openingReview,
  practiceReview,
  quizFor,
  reviewToResume,
  wordsStillThere,
  type ReviewState,
} from './reviewState.ts'
import { answer, startSession } from './session.ts'

interface ReviewSessionOptions {
  /** Which review this is (from the address), to tell a saved one apart. */
  scopeKey: string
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
}

/**
 * One review in progress, kept alive: the answers go to the server in batches (and once more
 * as the page is left or closed), the review is kept in the history entry and for the tab so
 * Back or a reload finds it, and the questions Penny writes take their place in the queue as
 * they arrive. Null `review` means nothing is due and no practice round has started.
 */
export function useReviewSession({
  scopeKey,
  missedDays,
  due,
  missedTotal,
  candidates,
  pool,
}: ReviewSessionOptions) {
  const location = useLocation()
  const navigate = useNavigate()
  const [kinds] = useState(() => availableKinds())
  const [review, setReview] = useState<ReviewState | null>(() =>
    openingReview(location.state, { scopeKey, missedDays, due, missedTotal, pool, kinds }),
  )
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

  /** The question on screen was answered and the learner went on. */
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

  /** Asks `words` again, in a new round. */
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

  /** The learner would rather not wait for the question Penny is writing: the app asks one. */
  function skipPending() {
    const now = latest.current
    const asked = now?.session.queue.at(0)
    if (!now || asked?.kind !== 'pending') return
    const item = [{ word: asked.word, kind: asked.want }]
    const settled = settlePending(now.session.queue, item, null, pool)
    commit({ ...now, session: { ...now.session, queue: settled } })
  }

  return {
    review,
    /** True while answers are on their way to the server. */
    sending: sending > 0,
    saveFailed,
    /** Sends the answers not sent yet: "Retry" after a failure. */
    retrySave: () => flush(),
    goOn,
    restart,
    skipPending,
    /** Starts a practice round, nothing being due. */
    practise: () => commit(practiceReview(scopeKey, candidates, pool, kinds)),
  }
}
