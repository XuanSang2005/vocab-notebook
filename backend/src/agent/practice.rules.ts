import { countCharacters } from '../validation/max-characters.decorator'
import { mentionsTerm, readAsked } from './answer.rules'
import { fitsTerm, isFormOf } from './story.rules'
import { patternParts } from './term-pattern'

/**
 * The review questions the AI helper writes and grades, and how its answers are read.
 *
 * - `context-blank`: a new sentence (never the learner's own example) with the word left out;
 *   the learner types it, in the form the sentence needs.
 * - `pick-usage`: three sentences, one using the word well and two using it wrongly (the
 *   wrong partner word, sense, register or grammar); the learner picks the good one.
 * - `translate`: a Vietnamese sentence to put into English with the word; the AI grades it.
 * - `write-sentence`: the learner writes a sentence of their own with the word; the AI grades
 *   it. Nothing is written beforehand for this one.
 * - `answer-question`: the AI asks a short personal question that a good answer would use the
 *   word in ("What do you do when you want to rest well before a big day?" for "get a better
 *   night's sleep"); the learner answers in a sentence or two with it, and the AI grades that.
 */

/** The kinds the helper writes beforehand (POST /api/agent/practice-questions). */
export const WRITTEN_KINDS = [
  'context-blank',
  'pick-usage',
  'translate',
  'answer-question',
] as const
export type WrittenKind = (typeof WRITTEN_KINDS)[number]

/** The kinds the helper grades (POST /api/agent/grade-sentence). */
export const GRADED_KINDS = ['translate', 'write-sentence', 'answer-question'] as const
export type GradedKind = (typeof GRADED_KINDS)[number]

/** How a sentence was judged: right, right but for a small slip, or wrong. */
export const VERDICTS = ['correct', 'minor', 'wrong'] as const
export type Verdict = (typeof VERDICTS)[number]

export const PRACTICE_LIMITS = {
  /** The most questions asked for in one request: a few at a time, so the first come quickly. */
  itemsMax: 8,
  /** The most characters in a sentence the learner writes, and in a sentence sent back. */
  sentenceMax: 500,
  /** The most characters in a note: one or two short sentences. */
  noteMax: 300,
  /** How many wrong sentences a pick-usage question has. */
  wrongUsages: 2,
}

/** The messages these routes answer with when a request cannot be used (400). */
export const PRACTICE_MESSAGES = {
  itemsRequired: 'Items are required.',
  itemsNotList: 'Items must be a list.',
  itemsEmpty: 'Ask for at least one question.',
  itemsTooMany: `Ask for at most ${PRACTICE_LIMITS.itemsMax} questions at a time.`,
  wordIdNotUuid: 'Each question needs the id of its word (wordId).',
  writtenKindUnknown: `The kind must be one of: ${WRITTEN_KINDS.join(', ')}.`,
  gradedKindUnknown: `The kind must be one of: ${GRADED_KINDS.join(', ')}.`,
  answerRequired: 'Write a sentence first.',
  answerNotText: 'The sentence must be text.',
  answerTooLong: `The sentence must be at most ${PRACTICE_LIMITS.sentenceMax} characters.`,
  sourceRequired: 'A translation needs the Vietnamese sentence it translates (source).',
  questionRequired: 'An answer needs the question it answers (source).',
  sourceNotText: 'The Vietnamese sentence must be text.',
  sourceTooLong: `The Vietnamese sentence must be at most ${PRACTICE_LIMITS.sentenceMax} characters.`,
  /** 502: the AI answered, but not with something usable. */
  badGrade: 'The helper could not grade this sentence. Try again in a moment.',
  /** 422: the AI declined to grade this sentence. */
  declined: 'The helper cannot grade that sentence.',
}

/** One question the helper wrote, as the route sends it. */
export type WrittenQuestion =
  | {
      wordId: string
      kind: 'context-blank'
      /** The sentence cut at each place the word stands: the gaps go between the parts. */
      parts: string[]
      /** The word as the sentence uses it (for example "kept up with"). */
      answer: string
    }
  | {
      wordId: string
      kind: 'pick-usage'
      /** Three sentences, in the order to show them; each with a note saying why it is right or wrong. */
      options: Array<{ sentence: string; note: string }>
      /** The place of the good sentence in `options`. */
      answer: number
    }
  | {
      wordId: string
      kind: 'translate'
      /** The sentence to translate, in Vietnamese. */
      vietnamese: string
      /** A good English translation that uses the word, shown after the answer. */
      reference: string
    }
  | {
      wordId: string
      kind: 'answer-question'
      /** The question to answer, in English, without the word in it. */
      question: string
      /** A short answer that uses the word, shown after the learner's. */
      sample: string
    }

/** How the helper judged a sentence the learner wrote. */
export interface SentenceGrade {
  verdict: Verdict
  /** One or two short sentences, in Vietnamese: what is right or wrong about it. */
  feedback: string
  /** The learner's sentence put right, or made more natural. Empty when it needs nothing. */
  better: string
}

/** The text of `value` trimmed and cut to `max` characters; empty when it is not text. */
function text(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim().replace(/\s+/g, ' ')
  return countCharacters(trimmed) <= max
    ? trimmed
    : Array.from(trimmed).slice(0, max).join('').trimEnd()
}

/** Text as it is compared: no difference of case, spacing or how accents are stored. */
function normalise(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

/**
 * `sentence` cut at every place `answer` stands as whole words, ignoring case: "meet" is cut
 * out of "to meet the", never out of "meeting". Null when the answer is not in the sentence,
 * or the sentence is nothing but the answer.
 */
export function cutAt(sentence: string, answer: string): string[] | null {
  const needle = answer.normalize('NFC').trim()
  if (needle === '') return null
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu')
  const parts = sentence.normalize('NFC').split(pattern)
  if (parts.length < 2 || !/\p{L}/u.test(parts.join(''))) return null
  return parts
}

/** A copy of `items` in random order. */
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items]
  for (let last = copy.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1))
    ;[copy[last], copy[other]] = [copy[other]!, copy[last]!]
  }
  return copy
}

/** What the generation request was about: the word and the kind asked for, by its place. */
export interface AskedItem {
  wordId: string
  kind: WrittenKind
  /** The learner's own example, which a context-blank sentence must not repeat. */
  example: string | null
  /** The word as noted: a pattern's gap may hold only its fixed words (see `fitsTerm`). */
  term: string
  /**
   * The word's key words (see shared/src/focus.ts): when it has some, the gap holds only them,
   * in the form the sentence needs, and the rest of the phrase stays in the sentence.
   */
  focus?: string | null
}

/**
 * Reads the answer to a generation request. The API enforces its shape, but the content is
 * still the model's: an item that is not a usable question of the kind asked is dropped (the
 * review then asks another kind of question about that word). At most one question per asked
 * item, in the order asked.
 */
export function readQuestions(
  json: string,
  asked: readonly AskedItem[],
  random: () => number = Math.random,
): WrittenQuestion[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return []
  }
  const items = (parsed as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return []

  const found = new Map<number, WrittenQuestion>()
  for (const raw of items as Array<Record<string, unknown> | null>) {
    if (typeof raw !== 'object' || raw === null) continue
    const index = raw.index
    if (typeof index !== 'number' || !Number.isInteger(index) || found.has(index)) continue
    const item = asked[index]
    if (!item) continue

    const question = readOne(raw, item, random)
    if (question) found.set(index, question)
  }
  return [...found.entries()].sort(([a], [b]) => a - b).map(([, question]) => question)
}

/** One item of the generation answer as a question of the kind asked, or null. */
function readOne(
  raw: Record<string, unknown>,
  item: AskedItem,
  random: () => number,
): WrittenQuestion | null {
  const { sentenceMax, noteMax, wrongUsages } = PRACTICE_LIMITS

  switch (item.kind) {
    case 'context-blank': {
      const sentence = text(raw.sentence, sentenceMax)
      const answer = text(raw.answer, sentenceMax)
      // A sentence the learner already knows by heart tests nothing.
      if (item.example !== null && normalise(sentence) === normalise(item.example)) return null
      // With key words, the gap holds only them ("met" for "meet" in "meet hygiene standards").
      // A pattern word's gap holds only its fixed words, never what the sentence put in its
      // slots. Other words are not checked here: an irregular form ("went") is a fair gap.
      if (item.focus) {
        if (!isFormOf(answer, item.focus)) return null
      } else if (patternParts(item.term) !== null && !fitsTerm(answer, item.term)) return null
      const parts = cutAt(sentence, answer)
      return parts ? { wordId: item.wordId, kind: 'context-blank', parts, answer } : null
    }

    case 'pick-usage': {
      const right = text(raw.correct, sentenceMax)
      const rightNote = text(raw.correctNote, noteMax)
      const wrong = (Array.isArray(raw.wrong) ? raw.wrong : [])
        .map((entry: { sentence?: unknown; why?: unknown } | null) => ({
          sentence: text(entry?.sentence, sentenceMax),
          note: text(entry?.why, noteMax),
        }))
        .filter((entry) => entry.sentence !== '' && entry.note !== '')
      if (right === '' || wrong.length < wrongUsages) return null
      const chosen = [{ sentence: right, note: rightNote }, ...wrong.slice(0, wrongUsages)]
      // Three different sentences, or the question cannot be answered.
      if (new Set(chosen.map((option) => normalise(option.sentence))).size < chosen.length) {
        return null
      }
      const options = shuffle(chosen, random)
      return {
        wordId: item.wordId,
        kind: 'pick-usage',
        options,
        answer: options.findIndex((option) => option.sentence === right),
      }
    }

    case 'translate': {
      const vietnamese = text(raw.vietnamese, sentenceMax)
      const reference = text(raw.reference, sentenceMax)
      if (vietnamese === '' || reference === '') return null
      return { wordId: item.wordId, kind: 'translate', vietnamese, reference }
    }

    case 'answer-question': {
      // The sample answer comes in `reference`, the field a translation's answer uses.
      const question = readAsked(raw.question)
      const sample = text(raw.reference, sentenceMax)
      if (question === null || sample === '' || mentionsTerm(question, item.term)) return null
      return { wordId: item.wordId, kind: 'answer-question', question, sample }
    }
  }
}

/**
 * Reads the answer to a grading request. Null when it is not a usable grade (the route then
 * answers 502 and the learner can try again or judge the sentence themselves).
 */
export function readGrade(json: string, answer: string): SentenceGrade | null {
  let parsed: Record<string, unknown> | null
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null

  const verdict = parsed.verdict
  if (typeof verdict !== 'string' || !(VERDICTS as readonly string[]).includes(verdict)) return null
  const feedback = text(parsed.feedback, PRACTICE_LIMITS.noteMax)
  if (feedback === '') return null
  const better = text(parsed.better, PRACTICE_LIMITS.sentenceMax)

  return {
    verdict: verdict as Verdict,
    feedback,
    // The learner's own sentence again is no suggestion.
    better: normalise(better) === normalise(answer) ? '' : better,
  }
}
