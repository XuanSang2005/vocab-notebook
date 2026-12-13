import { REVIEW_LIMITS, type DueItem } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { shuffle, type Question, type Random } from './quiz.ts'

/** The most words one review holds. */
export const REVIEW_SIZE = 20

/**
 * Which words a review draws from: every word (`all`), one topic's words, or the words
 * without a topic (`unsorted`).
 */
export type Scope = { kind: 'all' } | { kind: 'unsorted' } | { kind: 'topic'; id: string }

/** Reads the scope from the `topic` value in the address: nothing, `unsorted`, or a topic's id. */
export function parseScope(topicParam: string | null): Scope {
  if (topicParam === null || topicParam === '') return { kind: 'all' }
  if (topicParam === 'unsorted') return { kind: 'unsorted' }
  return { kind: 'topic', id: topicParam }
}

/** The `topic` value of the address for `scope`: a topic's id, `unsorted`, or null for every word. */
export function scopeParam(scope: Scope): string | null {
  return scope.kind === 'all' ? null : scope.kind === 'unsorted' ? 'unsorted' : scope.id
}

/**
 * How many days back a review of missed words looks, from the `missed` value in the address:
 * a whole number from 1 to 90. Null for anything else (then it is an ordinary review).
 */
export function parseMissedDays(missedParam: string | null): number | null {
  if (missedParam === null || !/^\d+$/.test(missedParam)) return null
  const days = Number(missedParam)
  return days >= 1 && days <= REVIEW_LIMITS.missedDaysMax ? days : null
}

/** A period of days, for "in the last …": "day", "7 days". */
export function dayLabel(days: number): string {
  return days === 1 ? 'day' : `${days} days`
}

/** The words that belong to `scope`, in their original order. */
export function wordsInScope(words: Word[], scope: Scope): Word[] {
  if (scope.kind === 'all') return words
  const topicId = scope.kind === 'topic' ? scope.id : null
  return words.filter((word) => word.topicId === topicId)
}

/**
 * The words a review asks about, from GET /api/reviews/due (due words first, then new ones),
 * at most `size` of them. The server knows the topics but not "unsorted", so for that scope
 * it is asked for more words and the ones in a topic are left out here.
 */
export function dueDeck(items: DueItem[], scope: Scope, size = REVIEW_SIZE): DueItem[] {
  const inScope =
    scope.kind === 'unsorted' ? items.filter((item) => item.word.topicId === null) : items
  return inScope.slice(0, size)
}

/** How many of `items` are due again, and how many were never reviewed. */
export function deckCounts(items: DueItem[]): { due: number; fresh: number } {
  const fresh = items.filter((item) => item.review.state === 'new').length
  return { due: items.length - fresh, fresh }
}

/**
 * The words of a practice round, asked when nothing is due: up to `size` of `words`, picked
 * at random so each round asks different ones.
 */
export function pickForPractice(
  words: Word[],
  size = REVIEW_SIZE,
  random: Random = Math.random,
): Word[] {
  return shuffle(words, random).slice(0, size)
}

/** One run through a set of questions. Never changed in place: `answer` returns a new one. */
export interface Session {
  /** The questions still to be answered correctly. The first one is on screen. */
  queue: Question[]
  /** How many words the review started with. */
  total: number
  /** The words answered wrongly at least once, in the order they were first missed. */
  missed: Word[]
}

/** A new review that asks `questions` in the order given. */
export function startSession(questions: Question[]): Session {
  return { queue: questions, total: questions.length, missed: [] }
}

/**
 * The session after the question on screen is answered. A word answered correctly leaves the
 * review; any other goes to the back of the queue, to be asked again after the rest, with
 * the question `retry` makes for it.
 */
export function answer(
  session: Session,
  correct: boolean,
  retry: (question: Question) => Question,
): Session {
  const [current, ...rest] = session.queue
  if (current === undefined) return session
  if (correct) return { ...session, queue: rest }

  const alreadyMissed = session.missed.some((word) => word.id === current.word.id)
  return {
    ...session,
    queue: [...rest, retry(current)],
    missed: alreadyMissed ? session.missed : [...session.missed, current.word],
  }
}
