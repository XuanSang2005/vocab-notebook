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
 * Penny's kinds for each level past `new`, each with its weight: how many turns it gets for
 * one turn of a kind of weight 1. A word being learned meets it in a new sentence, picks the
 * sentence that uses it well, or translates a Vietnamese sentence with it; a learned word is
 * also written in a sentence of the learner's own, and used to answer a question of Penny's.
 *
 * Translating comes up most for a learned word (a third of its questions, twice as often as
 * each other kind): most words are collocations and phrases, and saying a Vietnamese idea in
 * English with the exact phrase is the practice the learner asked for most.
 */
export const AI_KIND_WEIGHTS: Record<
  Exclude<Level, 'new'>,
  Readonly<Partial<Record<AiKind, number>>>
> = {
  learning: { 'context-blank': 1, 'pick-usage': 1, translate: 1 },
  review: {
    translate: 2,
    'write-sentence': 1,
    'answer-question': 1,
    'context-blank': 1,
    'pick-usage': 1,
  },
}

/** The kinds each level past `new` may be asked (see `AI_KIND_WEIGHTS`). */
export const AI_KINDS_BY_LEVEL: Record<Exclude<Level, 'new'>, readonly AiKind[]> = {
  learning: Object.keys(AI_KIND_WEIGHTS.learning) as AiKind[],
  review: Object.keys(AI_KIND_WEIGHTS.review) as AiKind[],
}

/**
 * One round of turns for `weights`: the kinds in an order shuffled once, each as many times
 * as its weight, its turns spread evenly over the round, so a kind with two turns is never
 * asked twice in a row, not even from the end of one round to the start of the next.
 *
 * Each turn gets a place between 0 and 1: a kind's first turn is placed by its place in the
 * shuffled order, its others evenly after it (`(turn + offset) / weight`); the round is the
 * turns sorted by place.
 */
export function turnOrder(
  weights: Readonly<Partial<Record<AiKind, number>>>,
  random: Random = Math.random,
): AiKind[] {
  const kinds = shuffle(Object.keys(weights) as AiKind[], random)
  const turns = kinds.flatMap((kind, index) => {
    const weight = weights[kind] ?? 0
    const offset = (index + 0.5) / kinds.length
    return Array.from({ length: weight }, (_, turn) => ({ kind, place: (turn + offset) / weight }))
  })
  return turns.sort((a, b) => a.place - b.place).map((turn) => turn.kind)
}

/** The kinds the app falls back on when Penny cannot write a question: a blank in the word's own example, else typing it. */
const FALLBACK_KINDS: readonly LocalKind[] = ['fill-blank', 'type-term']

/** What Penny has written, or is writing, ahead of the review for a word (see prepared.ts). */
export type Prepared = (
  word: Word,
) => { kind: WrittenKind; question: WrittenQuestion | null } | null

/**
 * Penny's kind of question for each of `words` past `new`: each level's kinds take turns, in
 * an order shuffled once, a kind of weight 2 twice a round (see `turnOrder`). Used to plan a
 * review, and to have its questions written ahead.
 */
export function aiKindsFor(
  words: ReadonlyArray<{ word: Word; level: Exclude<Level, 'new'> }>,
  random: Random = Math.random,
): Array<{ word: Word; kind: AiKind }> {
  const orders = {
    learning: turnOrder(AI_KIND_WEIGHTS.learning, random),
    review: turnOrder(AI_KIND_WEIGHTS.review, random),
  }
  const turns = { learning: 0, review: 0 }
  return words.map(({ word, level }) => {
    const order = orders[level]
    return { word, kind: order[turns[level]++ % order.length]! }
  })
}

/**
 * One question per word. New words (and every word when `ai` is false) are asked with the
 * app's own `kinds`, which take turns as in `buildQuiz`. The others are asked with Penny's
 * kinds for their level, which take turns too (see `aiKindsFor`); a word whose question Penny
 * still has to write gets a `pending` question in its place.
 *
 * A word whose question Penny wrote (or is writing) ahead of the review, of a kind its level
 * may be asked, is asked that question (`prepared`): at once when it is written.
 *
 * The questions that can be asked at once come first, so Penny has time to write the others.
 * `levels` maps a word's id to its level; a word missing from it counts as `new`.
 */
export function planQuiz(
  words: Word[],
  levels: Readonly<Record<string, Level>>,
  pool: Word[],
  options: { kinds: readonly LocalKind[]; ai: boolean; random?: Random; prepared?: Prepared },
): Question[] {
  const { kinds, ai, random = Math.random, prepared = () => null } = options
  const levelFor = (word: Word): Level => (ai ? (levels[word.id] ?? 'new') : 'new')

  const local = buildQuiz(
    words.filter((word) => levelFor(word) === 'new'),
    pool,
    random,
    kinds,
  )

  const ready: Question[] = []
  const pending: Question[] = []
  const others: Array<{ word: Word; level: Exclude<Level, 'new'> }> = []
  for (const word of words) {
    const level = levelFor(word)
    if (level === 'new') continue
    const ahead = prepared(word)
    if (ahead && AI_KINDS_BY_LEVEL[level].includes(ahead.kind)) {
      if (ahead.question) ready.push(fromWritten(word, ahead.question))
      else pending.push({ kind: 'pending', word, want: ahead.kind })
    } else {
      others.push({ word, level })
    }
  }

  for (const { word, kind } of aiKindsFor(others, random)) {
    if (isWrittenKind(kind)) pending.push({ kind: 'pending', word, want: kind })
    else ready.push(makeQuestion(word, kind, pool, random) ?? { kind: 'type-term', word })
  }

  return [...local, ...ready, ...pending]
}

/** What to ask Penny for: the `pending` questions of `queue`, at most once each. */
export function pendingItems(queue: Question[]): Array<{ word: Word; kind: WrittenKind }> {
  const seen = new Set<string>()
  const items: Array<{ word: Word; kind: WrittenKind }> = []
  for (const question of queue) {
    if (question.kind !== 'pending') continue
    const key = itemKey(question.word.id, question.want)
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ word: question.word, kind: question.want })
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
  asked: ReadonlyArray<{ word: Word; kind: WrittenKind }>,
  written: WrittenQuestion[] | null,
  pool: Word[],
  random: Random = Math.random,
): Question[] {
  const askedKeys = new Set(asked.map((item) => itemKey(item.word.id, item.kind)))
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
