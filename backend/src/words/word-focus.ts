import { ValidateBy, type ValidationOptions } from 'class-validator'

/**
 * A word's key words (`focus`): the part of its term a learner most needs to remember. Most
 * entries of a notebook are phrases ("meet hygiene standards", "a clear career path"), and
 * what is hard about a phrase is usually one part of it: the partner verb ("meet", not
 * "reach"), the adjective ("clear"), the preposition ("credit for"). Review gaps ask only for
 * that part and leave the rest of the phrase in the sentence.
 *
 * The focus is a run of one to three words of the term, side by side, as the term writes them.
 * The frontend's `focusInTerm` (frontend/src/types/focus.ts) reads it the same way.
 */

/** The most words key words may have: more than that is most of the phrase again. */
export const FOCUS_MAX_WORDS = 3

/** A word of a term as it is compared: lower case, straight apostrophes, no end punctuation. */
function comparable(token: string): string {
  return token
    .normalize('NFC')
    .toLocaleLowerCase()
    .replace(/[‘’ʼ`´]/gu, "'")
    .replace(/[,;:.!?]+$/u, '')
}

/** The words of `text`, split at spaces. */
function wordsOf(text: string): string[] {
  return text.trim().split(/\s+/u).filter(Boolean)
}

/**
 * `focus` as the term writes it ("Meet" in "meet hygiene standards" gives "meet"), or null
 * when it is not one to three whole words of the term, side by side. Case, spacing and the
 * kind of apostrophe do not count.
 */
export function focusInTerm(term: string, focus: string): string | null {
  const termWords = wordsOf(term)
  const focusWords = wordsOf(focus).map(comparable)
  if (focusWords.length === 0 || focusWords.length > FOCUS_MAX_WORDS) return null
  if (focusWords.some((word) => word === '')) return null

  const compared = termWords.map(comparable)
  for (let start = 0; start + focusWords.length <= compared.length; start++) {
    if (focusWords.every((word, index) => compared[start + index] === word)) {
      return termWords
        .slice(start, start + focusWords.length)
        .map((word, index) =>
          // The last word of the run loses the punctuation that ends it in the term.
          index === focusWords.length - 1 ? word.replace(/[,;:.!?]+$/u, '') : word,
        )
        .join(' ')
    }
  }
  return null
}

/**
 * Validation rule for a body that has the term too (a new word, a word of an import): the key
 * words are words of the body's `term` (see `focusInTerm`). A term that is itself not valid
 * is reported by its own rules, so it is not held against the key words.
 */
export function FocusInTerm(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'focusInTerm',
      validator: {
        validate: (value: unknown, args) => {
          const term = (args?.object as { term?: unknown } | undefined)?.term
          if (typeof term !== 'string' || term === '') return true
          return typeof value === 'string' && focusInTerm(term, value) !== null
        },
      },
    },
    options,
  )
}
