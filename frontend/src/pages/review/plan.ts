import type { WrittenKind, WrittenQuestion } from '../../api/agent.ts'
import type { ReviewStateName } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import {
  buildQuiz,
  fromWritten,
  isWrittenKind,
  makeQuestion,
  shuffle,
  type AiKind,
  type LocalKind,
  type Question,
  type Random,
} from './quiz.ts'

/**
 * How far along a word is, for choosing its kind of question:
 * - `new`: never reviewed. Asked with the app's own kinds (pick the meaning, type the word…),
 *   to get to know it.
 * - `learning`: reviewed, still on its first steps, or forgotten and being relearned.
 * - `review`: learned. Asked to really use it.
 */
export type Level = 'new' | 'learning' | 'review'

/** The level of a word from its review state, as GET /api/reviews/due sends it. */
export function levelOf(state: ReviewStateName): Level {
  if (state === 'new') return 'new'
  if (state === 'review') return 'review'
  return 'learning'
}

/**
 * Penny's kinds for each level past `new`: a word being learned meets it in a new sentence,
 * or picks the sentence that uses it well; a learned word is also translated into and
 * written in a sentence of the learner's own.
 */
export const AI_KINDS_BY_LEVEL: Record<Exclude<Level, 'new'>, readonly AiKind[]> = {
  learning: ['context-blank', 'pick-usage'],
  review: ['translate', 'write-sentence', 'context-blank', 'pick-usage'],
}

/** The kinds the app falls back on when Penny cannot write a question: a blank in the word's own example, else typing it. */
const FALLBACK_KINDS: readonly LocalKind[] = ['fill-blank', 'type-term']

/**
 * One question per word. New words (and every word when `ai` is false) are asked with the
 * app's own `kinds`, which take turns as in `buildQuiz`. The others are asked with Penny's
 * kinds for their level, which take turns too; a word whose question Penny still has to write
 * gets a `pending` question in its place.
 *
 * The questions that can be asked at once come first, so Penny has time to write the others.
 * `levels` maps a word's id to its level; a word missing from it counts as `new`.
 */
export function planQuiz(
  words: Word[],
  levels: Readonly<Record<string, Level>>,
  pool: Word[],
  options: { kinds: readonly LocalKind[]; ai: boolean; random?: Random },
): Question[] {
  const { kinds, ai, random = Math.random } = options
  const levelFor = (word: Word): Level => (ai ? (levels[word.id] ?? 'new') : 'new')

  const local = buildQuiz(
    words.filter((word) => levelFor(word) === 'new'),
    pool,
    random,
    kinds,
  )

  // Each level's kinds take turns, in an order shuffled once per quiz.
  const orders = {
    learning: shuffle(AI_KINDS_BY_LEVEL.learning, random),
    review: shuffle(AI_KINDS_BY_LEVEL.review, random),
  }
  const turns = { learning: 0, review: 0 }
  const ready: Question[] = []
  const pending: Question[] = []
  for (const word of words) {
    const level = levelFor(word)
    if (level === 'new') continue
    const order = orders[level]
    const kind = order[turns[level]++ % order.length]!
    if (isWrittenKind(kind)) pending.push({ kind: 'pending', word, want: kind })
    else ready.push(makeQuestion(word, kind, pool, random) ?? { kind: 'type-term', word })
  }

  return [...local, ...ready, ...pending]
}

/** What to ask Penny for: the `pending` questions of `queue`, at most once each. */
export function pendingItems(queue: Question[]): Array<{ wordId: string; kind: WrittenKind }> {
  const seen = new Set<string>()
  const items: Array<{ wordId: string; kind: WrittenKind }> = []
  for (const question of queue) {
    if (question.kind !== 'pending') continue
    const key = itemKey(question.word.id, question.want)
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ wordId: question.word.id, kind: question.want })
  }
  return items
}

/** A key that names one question Penny is asked for. */
export function itemKey(wordId: string, kind: WrittenKind): string {
  return `${wordId}:${kind}`
}

/**
 * `queue` once Penny has answered about `asked`: each pending question she wrote becomes that
 * question, and each one she did not write (or all of them, when `written` is null because
 * the request failed) becomes a question of the app's own instead. Other questions, and
 * pending ones that were not asked about, stay as they are.
 */
export function settlePending(
  queue: Question[],
  asked: ReadonlyArray<{ wordId: string; kind: WrittenKind }>,
  written: WrittenQuestion[] | null,
  pool: Word[],
  random: Random = Math.random,
): Question[] {
  const askedKeys = new Set(asked.map((item) => itemKey(item.wordId, item.kind)))
  const byKey = new Map((written ?? []).map((one) => [itemKey(one.wordId, one.kind), one]))

  return queue.map((question) => {
    if (question.kind !== 'pending') return question
    const key = itemKey(question.word.id, question.want)
    if (!askedKeys.has(key)) return question
    const done = byKey.get(key)
    return done ? fromWritten(question.word, done) : fallback(question.word, pool, random)
  })
}

/** A question of the app's own about `word`, for when Penny could not write one. */
function fallback(word: Word, pool: Word[], random: Random): Question {
  for (const kind of FALLBACK_KINDS) {
    const question = makeQuestion(word, kind, pool, random)
    if (question) return question
  }
  return { kind: 'type-term', word }
}
