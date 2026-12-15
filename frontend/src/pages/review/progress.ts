import { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { REVIEW_LIMITS, type QuizAnswer, type ReviewResult } from '../../types/review.ts'

/**
 * Saving the review's answers on the server (POST /api/reviews), which then decides when each
 * word comes back.
 *
 * The answers are kept in the review state, in the page's history entry, each with `sent`.
 * They go in small batches (see `SEND_EVERY`), at the end, and when the page is left. An
 * answer is marked sent as its request leaves, never after: the requests use `keepalive`, so
 * one on its way when the page is reloaded still arrives, and the reloaded page must not send
 * it again. An answer whose request failed is marked unsent again and goes with the next batch.
 *
 * This tab also remembers, outside React, which answers it sent. Going to a word's page and
 * back restores the history entry as it was when the page was left, which may be from before
 * the last request returned; what is remembered here corrects it (see `withDeliveries`).
 */

/** One answer, as the review keeps it. */
export interface RecordedAnswer extends QuizAnswer {
  /** Made in the browser, to tell answers apart. Never sent. */
  id: string
  ms: number
  answeredAt: string
  /** True once a request carrying it has left (and has not failed). */
  sent: boolean
}

/** The review sends its unsent answers once there are this many. */
export const SEND_EVERY = 5

/** The most answers in one request: well under the API's limit and keepalive's 64 KB. */
const MAX_PER_REQUEST = Math.min(50, REVIEW_LIMITS.answersMax)

/** Answer id → whether this tab sent it (its request left) or its request failed. */
const deliveries = new Map<string, 'sent' | 'failed'>()

/** Word id → when it comes back, as the latest answer from the server said. */
const knownComebacks = new Map<string, ReviewResult>()

/** The requests in order: one at a time, so the server applies the answers in order. */
let line: Promise<unknown> = Promise.resolve()

let counter = 0

/** A new id for an answer, unique in this tab and very likely beyond it. */
export function newAnswerId(): string {
  counter += 1
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
  return `${Date.now().toString(36)}-${counter}-${random}`
}

/**
 * A new answer to keep, unsent. `ms` is clamped to what the API accepts. `typo` (a right
 * answer with a spelling slip) is kept only when true, and `chosenWordId` (the word a wrong
 * answer picked) only when given.
 */
export function recordAnswer(
  wordId: string,
  kind: string,
  correct: boolean,
  ms: number,
  answeredAt: Date,
  typo = false,
  chosenWordId: string | null = null,
): RecordedAnswer {
  return {
    id: newAnswerId(),
    wordId,
    kind,
    correct,
    ...(typo && { typo: true }),
    ...(chosenWordId && { chosenWordId }),
    ms: Math.min(Math.max(Math.round(ms), 0), REVIEW_LIMITS.msMax),
    answeredAt: answeredAt.toISOString(),
    sent: false,
  }
}

/** The answers with `sent` as this tab last knew it (see the comment at the top). */
export function withDeliveries(answers: RecordedAnswer[]): RecordedAnswer[] {
  let changed = false
  const next = answers.map((answer) => {
    const delivery = deliveries.get(answer.id)
    const sent = delivery === undefined ? answer.sent : delivery === 'sent'
    if (sent === answer.sent) return answer
    changed = true
    return { ...answer, sent }
  })
  return changed ? next : answers
}

/** `results` with what this tab has heard since about the same words. */
export function withComebacks(
  results: Record<string, ReviewResult>,
  wordIds: Iterable<string>,
): Record<string, ReviewResult> {
  const next = { ...results }
  for (const wordId of wordIds) {
    const known = knownComebacks.get(wordId)
    if (known) next[wordId] = known
  }
  return next
}

/** The answers not sent yet, oldest first, as many as one request may carry. */
export function nextBatch(answers: RecordedAnswer[]): RecordedAnswer[] {
  return answers
    .filter((answer) => !answer.sent && deliveries.get(answer.id) !== 'sent')
    .slice(0, MAX_PER_REQUEST)
}

/** `answers` with those in `batch` marked sent (or unsent). */
export function markSent(
  answers: RecordedAnswer[],
  batch: RecordedAnswer[],
  sent = true,
): RecordedAnswer[] {
  const ids = new Set(batch.map((answer) => answer.id))
  return answers.map((answer) => (ids.has(answer.id) ? { ...answer, sent } : answer))
}

/**
 * What the API takes of an answer. `typo` and `chosenWordId` go only when there is one, as
 * older servers refuse them.
 */
const toApi = ({
  wordId,
  kind,
  correct,
  typo,
  chosenWordId,
  ms,
  answeredAt,
}: RecordedAnswer): QuizAnswer => ({
  wordId,
  kind,
  correct,
  ...(typo && { typo: true }),
  ...(chosenWordId && { chosenWordId }),
  ms,
  answeredAt,
})

const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404

/** Sends one group of answers and notes the outcome. */
async function post(answers: RecordedAnswer[]): Promise<ReviewResult[]> {
  try {
    const results = await reviewsApi.record(answers.map(toApi))
    for (const result of results) knownComebacks.set(result.wordId, result)
    return results
  } catch (error) {
    if (!isNotFound(error)) for (const answer of answers) deliveries.set(answer.id, 'failed')
    throw error
  }
}

/**
 * Sends `batch`. A 404 means a word was deleted since, and then the server saved nothing: the
 * answers are sent again word by word, and those about a deleted word are dropped (there is
 * nothing left to save them on).
 */
async function save(batch: RecordedAnswer[]): Promise<ReviewResult[]> {
  try {
    return await post(batch)
  } catch (error) {
    if (!isNotFound(error)) throw error
  }

  const byWord = new Map<string, RecordedAnswer[]>()
  for (const answer of batch)
    byWord.set(answer.wordId, [...(byWord.get(answer.wordId) ?? []), answer])

  const results: ReviewResult[] = []
  const groups = [...byWord.values()]
  for (const [index, group] of groups.entries()) {
    try {
      results.push(...(await post(group)))
    } catch (error) {
      if (isNotFound(error)) continue
      // The groups not tried yet were not saved either.
      for (const later of groups.slice(index + 1).flat()) deliveries.set(later.id, 'failed')
      throw error
    }
  }
  return results
}

/**
 * Sends `batch` and resolves with when its words come back; rejects with an `ApiError` when
 * it was not saved. Answers this tab already sent are left out, so nothing is sent twice.
 *
 * Requests wait for the one before. `now` skips the wait, for the page being closed: by
 * then nothing that waits would ever start.
 */
export function deliver(
  batch: RecordedAnswer[],
  { now = false }: { now?: boolean } = {},
): Promise<ReviewResult[]> {
  const fresh = batch.filter((answer) => deliveries.get(answer.id) !== 'sent')
  if (fresh.length === 0) return Promise.resolve([])
  // Noted before the request leaves: see the comment at the top.
  for (const answer of fresh) deliveries.set(answer.id, 'sent')

  const run = () => save(fresh)
  const result = now ? run() : line.then(run, run)
  const settled = result.catch(() => undefined)
  // The next request waits for this one, and for any still on its way.
  line = now ? Promise.all([line, settled]) : settled
  return result
}

/** Forgets what this tab sent, as a reload does. For tests. */
export function forgetDeliveries() {
  deliveries.clear()
  knownComebacks.clear()
  line = Promise.resolve()
}
