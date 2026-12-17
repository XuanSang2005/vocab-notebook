import { AGENT_CONNECTED } from '../../api/agent.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { REVIEW_LIMITS, type DueItem, type ReviewResult } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { withComebacks, withDeliveries, type RecordedAnswer } from './progress.ts'
import { levelOf, planQuiz, type Level } from './plan.ts'
import { preparedFor } from './prepared.ts'
import { keptReview } from './resume.ts'
import { shuffle, type LocalKind } from './quiz.ts'
import { dayLabel, deckCounts, pickForPractice, startSession, type Session } from './session.ts'

/** Everything about one review in progress. Plain data, so it can be kept in the history entry. */
export interface ReviewState {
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
export function reviewToResume(state: unknown, scopeKey: string): ReviewState | null {
  const inHistory = storedReview(state, scopeKey)
  if (inHistory) return inHistory
  const kept = storedReview({ review: keptReview(scopeKey) }, scopeKey)
  return kept && Array.isArray(kept.session?.queue) && kept.session.queue.length > 0 ? kept : null
}

/** Whether every word the review shows or links to still exists. */
export function wordsStillThere(review: ReviewState, pool: Word[]): boolean {
  const ids = new Set(pool.map((word) => word.id))
  return [...review.deck, ...review.round, ...review.session.missed].every((word) =>
    ids.has(word.id),
  )
}

/**
 * The questions about `words`, in a new random order. Those Penny wrote ahead of the review
 * (see prepared.ts) are used as they are.
 */
export function quizFor(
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

/** What a review session starts from. */
export interface ReviewStart {
  /** Which review this is (from the address), to tell a saved one apart. */
  scopeKey: string
  /** For a review of the words missed lately: how many days back. Null otherwise. */
  missedDays: number | null
  /** The words due now and the new ones, at most 20, as the server ranks them. */
  due: DueItem[]
  /** For a review of missed words: how many were missed in all (the review asks at most 20). */
  missedTotal: number
  /** Every word in the notebook: the wrong answers of the questions are taken from it. */
  pool: Word[]
  kinds: readonly LocalKind[]
}

/**
 * The review a session opens with: the one to take up again (see `reviewToResume`), corrected
 * with what this tab knows happened since it was kept, or else a new one of the words due.
 * Null when nothing is due: the "all caught up" card shows then.
 */
export function openingReview(
  historyState: unknown,
  { scopeKey, missedDays, due, missedTotal, pool, kinds }: ReviewStart,
): ReviewState | null {
  const saved = reviewToResume(historyState, scopeKey)
  if (saved && wordsStillThere(saved, pool)) {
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
}

/** A practice round of words picked at random from `candidates`, for when nothing is due. */
export function practiceReview(
  scopeKey: string,
  candidates: Word[],
  pool: Word[],
  kinds: readonly LocalKind[],
): ReviewState {
  const deck = pickForPractice(candidates)
  // Nothing is due, so these words have been met before: ask them to be used.
  const levels = Object.fromEntries(deck.map((word) => [word.id, 'review' as const]))
  return newReview(scopeKey, 'practice', deck, levels, pool, kinds, {
    counts: { due: 0, fresh: 0 },
    available: candidates.length,
  })
}

/**
 * The line above the progress bar: which words the review asks and how many, for example
 * "Trips: 12 words due now · 3 new". `label` is the topic's name, null for every word;
 * `place` says where the words are, for example "in Travel".
 */
export function reviewIntro(review: ReviewState, label: string | null, place: string): string {
  const { mode, deck, counts, available } = review
  if (mode === 'missed') {
    const days = dayLabel(review.missedDays ?? REVIEW_LIMITS.missedDaysDefault)
    const words =
      deck.length < available ? `${deck.length} of ${available}` : countLabel(deck.length)
    return `${label ? `${label}: ` : ''}Missed in the last ${days}: ${words}`
  }
  if (mode === 'practice') {
    return deck.length < available
      ? `Practice: ${deck.length} of ${countLabel(available)} ${place}`
      : `Practice: ${countLabel(deck.length)} ${place}`
  }
  const parts =
    counts.due > 0
      ? [`${countLabel(counts.due)} due now`, ...(counts.fresh > 0 ? [`${counts.fresh} new`] : [])]
      : [`${counts.fresh} new ${counts.fresh === 1 ? 'word' : 'words'}`]
  return `${label ? `${label}: ` : ''}${parts.join(' · ')}`
}
