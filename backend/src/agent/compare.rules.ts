import { createHash } from 'node:crypto'
import { countCharacters } from '../validation/max-characters.decorator'
import { cutAt } from './practice.rules'

/**
 * Penny's comparison card for two words the learner mixes up (POST /api/agent/compare-words):
 * a short explanation of the difference, in Vietnamese, and one English example sentence per
 * word. The review page blanks the word out of each sentence to make a "which word fits?"
 * question, so every sentence must contain its own word, never the other one.
 */

export const COMPARE_LIMITS = {
  /** The explanation: a few short sentences. */
  explanationMax: 600,
  /** An example sentence. */
  sentenceMax: 300,
  /** The word as an example spells it ("affected"): a term (80) with room for an ending. */
  answerMax: 120,
}

/** The messages this route answers with when it cannot help. Shown to the user. */
export const COMPARE_MESSAGES = {
  wordIdsNotPair: 'Send the ids of two words (wordIds).',
  sameWord: 'Pick two different words to compare.',
  /** 422: the AI declined to compare these words. */
  declined: 'Penny cannot compare these two words.',
  /** 502: the AI answered, but not with something usable. */
  badAnswer: 'Penny could not compare these words. Try again in a moment.',
}

/** One example sentence on the card. */
export interface ComparisonExample {
  wordId: string
  /** An English sentence that uses the word. */
  sentence: string
  /** The word exactly as the sentence spells it (for example "affected"). */
  answer: string
}

/** The comparison card as the route sends it, the words in the order they were asked. */
export interface WordComparisonCard {
  wordIds: [string, string]
  /** What tells the two apart, in Vietnamese, quoting the English words in English. */
  explanation: string
  /** One per word, in the order of `wordIds`. */
  examples: [ComparisonExample, ComparisonExample]
}

/** What the card depends on: if any of it changes, the card is written again. */
interface ComparedWord {
  id: string
  term: string
  meaning: string
}

/** The two words in the order the card is stored in: the smaller id first. */
export function storedOrder<T extends { id: string }>(a: T, b: T): [T, T] {
  return a.id < b.id ? [a, b] : [b, a]
}

/**
 * A fingerprint of the pair's terms and meanings, in stored order. A kept card whose source
 * differs was written about words that have changed since.
 */
export function comparisonSource(first: ComparedWord, second: ComparedWord): string {
  const text = JSON.stringify([first.term, first.meaning, second.term, second.meaning])
  return createHash('sha256').update(text).digest('hex')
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

/** What the AI wrote, as the card is stored: explanation, then each word's sentence and form. */
export interface ReadComparison {
  explanation: string
  first: { sentence: string; answer: string }
  second: { sentence: string; answer: string }
}

/**
 * Reads the AI's answer for `first` and `second` (in stored order). The API enforces its
 * shape, but the content is still the model's: null when it is not a usable card. Each
 * example must contain its word (so it can be blanked out), must not use the other word's
 * term as its answer (the question would have two right answers), and the two must differ.
 */
export function readComparison(
  json: string,
  first: ComparedWord,
  second: ComparedWord,
): ReadComparison | null {
  let parsed: Record<string, unknown> | null
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null

  const explanation = text(parsed.explanation, COMPARE_LIMITS.explanationMax)
  if (explanation === '') return null

  const example = (raw: unknown, other: ComparedWord) => {
    const entry = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
    const sentence = text(entry.sentence, COMPARE_LIMITS.sentenceMax)
    const answer = text(entry.answer, COMPARE_LIMITS.answerMax)
    if (cutAt(sentence, answer) === null) return null
    if (normalise(answer) === normalise(other.term)) return null
    return { sentence, answer }
  }
  const one = example(parsed.first, second)
  const two = example(parsed.second, first)
  if (!one || !two || normalise(one.sentence) === normalise(two.sentence)) return null
  return { explanation, first: one, second: two }
}
