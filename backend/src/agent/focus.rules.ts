import { focusInTerm } from '../words/word-focus'
import { patternParts } from './term-pattern'

/**
 * Penny picking a word's key words (`focus`, see words/word-focus.ts): the one to three words
 * of a phrase that review gaps ask for. She is asked for the words of a review that have none
 * yet, quietly, when the app opens; an answer that is not usable leaves the word without key
 * words, and its gaps ask for the whole term, as before.
 */

export const FOCUS_LIMITS = {
  /** The most words one request may ask about: one review's worth, and a short answer. */
  wordsMax: 30,
}

/** The messages POST /api/agent/word-focus answers with when a request cannot be used (400). */
export const FOCUS_MESSAGES = {
  wordIdsRequired: 'Choose the words (wordIds).',
  wordIdsNotList: 'The words (wordIds) must be a list.',
  wordIdsEmpty: 'Choose at least one word.',
  wordIdsTooMany: `Ask about at most ${FOCUS_LIMITS.wordsMax} words at a time.`,
  wordIdNotUuid: 'Each word must be given by its id.',
}

/** Words that never carry a phrase on their own: an article, or the "to" of an infinitive. */
const FILLERS = new Set(['a', 'an', 'the', 'to'])

/** True for a term of more than one word: a single word is its own key word. */
export function isPhrase(term: string): boolean {
  return term.trim().split(/\s+/u).length > 1
}

/**
 * `focus` as the term writes it when it is usable key words for `term`, or null: one to three
 * words of the term side by side (see `focusInTerm`), within one fixed part of a pattern (never
 * a slot such as "someone" or "A", which every sentence fills with other words), and not only
 * an article or "to".
 */
export function usableFocus(term: string, focus: unknown): string | null {
  if (typeof focus !== 'string') return null
  const found = focusInTerm(term, focus)
  if (found === null) return null
  if (found.split(' ').every((word) => FILLERS.has(word.toLowerCase()))) return null
  const parts = patternParts(term)
  if (parts !== null && !parts.some((part) => focusInTerm(part, found) !== null)) return null
  return found
}

/**
 * Reads the AI's answer: the key words for each of `terms`, by its place, or null where the
 * answer gave none that are usable (see `usableFocus`). The API enforces the JSON shape, but
 * the content is still the model's.
 */
export function readFocus(json: string, terms: readonly string[]): Array<string | null> {
  const picked: Array<string | null> = terms.map(() => null)
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return picked
  }
  const items = (parsed as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return picked

  for (const raw of items as Array<Record<string, unknown> | null>) {
    const index = raw?.index
    if (typeof index !== 'number' || !Number.isInteger(index)) continue
    const term = terms[index]
    // The first answer for a word counts.
    if (term === undefined || picked[index] !== null) continue
    picked[index] = usableFocus(term, raw?.focus)
  }
  return picked
}
