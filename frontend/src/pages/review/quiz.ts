import type { GradedKind, WrittenKind, WrittenQuestion } from '../../api/agent.ts'
import { isSpeechSupported } from '../../hooks/useSpeech.ts'
import type { Word } from '../../types/word.ts'
import { gradeTyped, type TypedGrade } from './spelling.ts'

/** Returns a number from 0 up to, not including, 1. `Math.random` unless a test passes its own. */
export type Random = () => number

/**
 * The kinds of question, in the order they take turns when nothing is shuffled:
 * - `choose-meaning`: the term is shown; pick its meaning from a few.
 * - `type-term`: the meaning is shown; type the term.
 * - `true-false`: the term is shown with a meaning; say whether they belong together.
 * - `fill-blank`: the example is shown with the term left out; type the term.
 * - `choose-term`: the meaning is shown; pick the term from a few.
 * - `unscramble`: the meaning and the term's letters, mixed up, are shown; type the term.
 * - `listen-type`: the term is read aloud, never shown; type it. Only where the browser can
 *   speak (see `availableKinds`).
 */
export const KINDS = [
  'choose-meaning',
  'type-term',
  'true-false',
  'fill-blank',
  'choose-term',
  'unscramble',
  'listen-type',
] as const

/** The kinds the app can ask on its own, with no help from the AI. */
export type LocalKind = (typeof KINDS)[number]

/**
 * The kinds that test whether a word can be used, written or graded by Penny (the AI helper):
 * - `context-blank`: a sentence the learner has never seen, with the word left out; type it,
 *   in the form the sentence needs.
 * - `pick-usage`: three sentences; pick the one that uses the word well.
 * - `translate`: a Vietnamese sentence; write it in English with the word. Penny grades it.
 * - `write-sentence`: write a sentence of your own with the word. Penny grades it.
 * - `answer-question`: Penny asks a short question about the learner's life; answer it in a
 *   sentence or two with the word. Penny grades it.
 *
 * Every kind but `write-sentence` is written beforehand (see `WrittenKind`): until it is, the
 * review holds a `pending` question in its place.
 */
export const AI_KINDS = [
  'context-blank',
  'pick-usage',
  'translate',
  'write-sentence',
  'answer-question',
] as const

export type AiKind = (typeof AI_KINDS)[number]

export type Kind = LocalKind | AiKind

/** True for the kinds Penny writes beforehand. */
export function isWrittenKind(kind: Question['kind']): kind is WrittenKind {
  return (
    kind === 'context-blank' ||
    kind === 'pick-usage' ||
    kind === 'translate' ||
    kind === 'answer-question'
  )
}

/** True for the kinds where the learner writes a sentence and Penny grades it. */
export function isGradedKind(kind: Question['kind']): kind is GradedKind {
  return kind === 'translate' || kind === 'write-sentence' || kind === 'answer-question'
}

/**
 * The kinds this browser can ask: every kind, less `listen-type` when it cannot read aloud.
 * `canSpeak` is asked of the browser unless a caller (a test) says.
 */
export function availableKinds(canSpeak: boolean = isSpeechSupported()): readonly LocalKind[] {
  return canSpeak ? KINDS : KINDS.filter((kind) => kind !== 'listen-type')
}

/** One question about one word. Everything random about it is decided when it is made. */
export type Question =
  | { kind: 'type-term' | 'listen-type'; word: Word }
  /** `letters` is the term in lower case with the letters of each of its words mixed up. */
  | { kind: 'unscramble'; word: Word; letters: string }
  /** `parts` is the example cut at each place the term stood: a blank goes between them. */
  | { kind: 'fill-blank'; word: Word; parts: string[] }
  /** `options` holds `word` and a few others, in the order to show them. */
  | { kind: 'choose-meaning' | 'choose-term'; word: Word; options: Word[] }
  /** `shown` is the word whose meaning is on screen: `word` itself when the pair is true. */
  | { kind: 'true-false'; word: Word; shown: Word }
  /** `parts` is Penny's sentence cut where the word stands; `answer` is the word as it stands there. */
  | { kind: 'context-blank'; word: Word; parts: string[]; answer: string }
  /** `options` are three sentences, each with Penny's note; `answer` is the place of the good one. */
  | {
      kind: 'pick-usage'
      word: Word
      options: Array<{ sentence: string; note: string }>
      answer: number
    }
  /** `vietnamese` is the sentence to translate; `reference` a good translation. */
  | { kind: 'translate'; word: Word; vietnamese: string; reference: string }
  | { kind: 'write-sentence'; word: Word }
  /** `question` is Penny's question, in English; `sample` an answer to it that uses the word. */
  | { kind: 'answer-question'; word: Word; question: string; sample: string }
  /** A question of kind `want` that Penny is still writing. It cannot be answered yet. */
  | { kind: 'pending'; word: Word; want: WrittenKind }

/**
 * What the user answered: the text typed (empty for "I don't know"), the id of the option
 * picked (for `pick-usage`, the place of the sentence, as text), or true/false.
 */
export type Response = string | boolean

/** The most answers a multiple-choice question offers, and the fewest worth asking with. */
const MAX_OPTIONS = 4
const MIN_OPTIONS = 3

/** A copy of `items` in random order. */
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const copy = [...items]
  for (let last = copy.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1))
    ;[copy[last], copy[other]] = [copy[other]!, copy[last]!]
  }
  return copy
}

/** Text as it is compared: no difference of case, of spacing, or of how accents are stored. */
function normalise(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

/** True when two texts are the same apart from case and spacing. */
export function sameText(a: string, b: string): boolean {
  return normalise(a) === normalise(b)
}

/**
 * The words of `pool` that can stand beside `word` as wrong answers: their `field` differs
 * from the word's and from each other's, so no two options read the same.
 */
function distractors(word: Word, pool: Word[], field: 'term' | 'meaning'): Word[] {
  const seen = new Set([normalise(word[field])])
  return pool.filter((other) => {
    const text = normalise(other[field])
    if (other.id === word.id || seen.has(text)) return false
    seen.add(text)
    return true
  })
}

/**
 * The example cut at every place the term stands, ignoring case: "A long layover." gives
 * ["A long ", "."]. Null when the example does not use the term, or is nothing but the term.
 */
export function blankOut(example: string | null, term: string): string[] | null {
  const needle = term.normalize('NFC').trim()
  if (!example || needle === '') return null

  const pattern = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
  const parts = example.normalize('NFC').split(pattern)
  if (parts.length < 2 || !/\p{L}/u.test(parts.join(''))) return null
  return parts
}

/**
 * The term in lower case with the letters of each of its words mixed up, never spelling the
 * term itself. Null when it is too short, or made of one repeated letter.
 */
export function scramble(term: string, random: Random = Math.random): string | null {
  const original = normalise(term)
  const tokens = original.split(' ').map((token) => [...token])
  const letterCount = tokens.reduce((sum, token) => sum + token.length, 0)
  if (letterCount < 3 || !tokens.some((token) => new Set(token).size > 1)) return null

  for (let attempt = 0; attempt < 5; attempt++) {
    const mixed = tokens.map((token) => shuffle(token, random).join('')).join(' ')
    if (mixed !== original) return mixed
  }
  // The shuffles kept landing on the term: move each word's first letter to its end instead.
  return tokens.map((token) => [...token.slice(1), ...token.slice(0, 1)].join('')).join(' ')
}

/**
 * A question of one kind about `word`, or null when that kind cannot be asked about it.
 * `pool` is every word in the notebook: the wrong answers are taken from it.
 * `type-term`, `listen-type` and `write-sentence` can always be asked (whether the browser
 * can speak, and whether Penny can grade, is up to the caller). The kinds Penny writes
 * beforehand cannot be made here: null (see `fromWritten`).
 */
export function makeQuestion(
  word: Word,
  kind: Kind,
  pool: Word[],
  random: Random = Math.random,
): Question | null {
  switch (kind) {
    case 'type-term':
    case 'listen-type':
    case 'write-sentence':
      return { kind, word }

    case 'context-blank':
    case 'pick-usage':
    case 'translate':
    case 'answer-question':
      return null

    case 'unscramble': {
      const letters = scramble(word.term, random)
      return letters === null ? null : { kind, word, letters }
    }

    case 'fill-blank': {
      const parts = blankOut(word.example, word.term)
      return parts === null ? null : { kind, word, parts }
    }

    case 'choose-meaning':
    case 'choose-term': {
      const others = distractors(word, pool, kind === 'choose-meaning' ? 'meaning' : 'term')
      if (others.length < MIN_OPTIONS - 1) return null
      const wrong = shuffle(others, random).slice(0, MAX_OPTIONS - 1)
      return { kind, word, options: shuffle([word, ...wrong], random) }
    }

    case 'true-false': {
      const others = distractors(word, pool, 'meaning')
      if (others.length === 0) return null
      // Half the time the meaning shown is the word's own.
      const truthful = random() < 0.5
      const shown = truthful ? word : (others[Math.floor(random() * others.length)] ?? word)
      return { kind, word, shown }
    }
  }
}

/**
 * One question per word, in the order of `words`. The kinds take turns, in an order shuffled
 * once per quiz; a kind that cannot be asked about a word passes its turn to the next.
 * `kinds` are the kinds that may be asked: by default those this browser can ask.
 */
export function buildQuiz(
  words: Word[],
  pool: Word[],
  random: Random = Math.random,
  kinds: readonly Kind[] = availableKinds(),
): Question[] {
  const order = shuffle(kinds, random)
  let turn = 0

  return words.map((word) => {
    for (let step = 0; step < order.length; step++) {
      const index = (turn + step) % order.length
      const question = makeQuestion(word, order[index]!, pool, random)
      if (question) {
        turn = index + 1
        return question
      }
    }
    return { kind: 'type-term', word }
  })
}

/**
 * Another question about the word of `previous`, of a different kind when one can be asked.
 * Used when the word comes back after a wrong answer. `kinds` as for `buildQuiz`.
 */
export function retryQuestion(
  previous: Question,
  pool: Word[],
  random: Random = Math.random,
  kinds: readonly Kind[] = availableKinds(),
): Question {
  // -1 when the kind is not among `kinds` (one of Penny's, say): the first kind is then next.
  const start = (kinds as readonly string[]).indexOf(previous.kind)
  // The last step comes back round to the same kind, made afresh.
  for (let step = 1; step <= kinds.length; step++) {
    const kind = kinds[(start + step) % kinds.length]!
    const question = makeQuestion(previous.word, kind, pool, random)
    if (question) return question
  }
  return { kind: 'type-term', word: previous.word }
}

/**
 * How `response` answers `question`: `exact` when right, `wrong` when not, and, for a typed
 * answer, `close` when it is right but for a small spelling slip (see `gradeTyped`).
 * `pool` is every word in the notebook: a typed answer that is another of its words is never
 * a slip.
 */
export function grade(question: Question, response: Response, pool: Word[] = []): TypedGrade {
  switch (question.kind) {
    case 'true-false':
      return response === (question.shown.id === question.word.id) ? 'exact' : 'wrong'
    case 'choose-meaning':
    case 'choose-term':
      return response === question.word.id ? 'exact' : 'wrong'
    case 'pick-usage':
      return response === String(question.answer) ? 'exact' : 'wrong'
    case 'context-blank':
      return typeof response === 'string' ? gradeInContext(question, response, pool) : 'wrong'
    // Penny grades these (see SentenceCard), and a pending question cannot be answered.
    case 'translate':
    case 'write-sentence':
    case 'answer-question':
    case 'pending':
      return 'wrong'
    default:
      return typeof response === 'string' ? gradeTyped(response, question.word, pool) : 'wrong'
  }
}

/**
 * A typed answer to a `context-blank` question: right when it is the word as the sentence
 * uses it ("kept up with"). The word in another form ("keep up with" where the sentence needs
 * "kept up with") is right but for a slip, like a spelling mistake.
 */
function gradeInContext(
  question: Extract<Question, { kind: 'context-blank' }>,
  response: string,
  pool: Word[],
): TypedGrade {
  const { word, answer } = question
  const inSentence = gradeTyped(response, { ...word, term: answer }, pool)
  if (inSentence !== 'wrong') return inSentence
  return gradeTyped(response, word, pool) === 'wrong' ? 'wrong' : 'close'
}

/** A question Penny wrote, about `word`, ready to ask. */
export function fromWritten(word: Word, written: WrittenQuestion): Question {
  switch (written.kind) {
    case 'context-blank':
      return { kind: 'context-blank', word, parts: written.parts, answer: written.answer }
    case 'pick-usage':
      return { kind: 'pick-usage', word, options: written.options, answer: written.answer }
    case 'translate':
      return {
        kind: 'translate',
        word,
        vietnamese: written.vietnamese,
        reference: written.reference,
      }
    case 'answer-question':
      return { kind: 'answer-question', word, question: written.question, sample: written.sample }
  }
}

/** Whether `response` counts as right: exactly, or with a small spelling slip (see `grade`). */
export function isCorrect(question: Question, response: Response, pool: Word[] = []): boolean {
  return grade(question, response, pool) !== 'wrong'
}
