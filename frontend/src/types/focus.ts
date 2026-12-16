/**
 * A word's key words (`focus`): the one to three words of a phrase a learner most needs to
 * remember ("meet" in "meet hygiene standards"). Review gaps ask only for these and leave the
 * rest of the phrase in the sentence. The backend's word-focus.ts reads them the same way.
 */

/** The most words key words may have. */
export const FOCUS_MAX_WORDS = 3

/** A word as it is compared: lower case, straight apostrophes, no punctuation at the end. */
function comparable(token: string): string {
  return token
    .normalize('NFC')
    .toLocaleLowerCase()
    .replace(/[‘’ʼ`´]/gu, "'")
    .replace(/[,;:.!?]+$/u, '')
}

/** The term cut around its key words, each piece exactly as the term writes it. */
export interface TermAroundFocus {
  /** What comes before the key words, with its space ("" when they start the term). */
  before: string
  /** The key words, as the term writes them. */
  focus: string
  /** What comes after them, with its space ("" when they end the term). */
  after: string
}

/**
 * The term cut around `focus` when `focus` is one to three whole words of it side by side
 * (case, spacing and the kind of apostrophe do not count); null when it is not.
 */
export function splitAtFocus(term: string, focus: string): TermAroundFocus | null {
  const tokens = [...term.matchAll(/\S+/gu)]
  const wanted = focus.trim().split(/\s+/u).filter(Boolean).map(comparable)
  if (wanted.length === 0 || wanted.length > FOCUS_MAX_WORDS || wanted.includes('')) return null

  for (let start = 0; start + wanted.length <= tokens.length; start++) {
    const run = tokens.slice(start, start + wanted.length)
    if (!run.every((token, index) => comparable(token[0]) === wanted[index])) continue
    const from = run[0]!.index
    const last = run.at(-1)!
    // The punctuation that ends the last word in the term stays outside the key words.
    const lastWord = last[0].replace(/[,;:.!?]+$/u, '')
    const to = last.index + lastWord.length
    return { before: term.slice(0, from), focus: term.slice(from, to), after: term.slice(to) }
  }
  return null
}

/** `focus` as the term writes it, or null when it is not key words of the term (see `splitAtFocus`). */
export function focusInTerm(term: string, focus: string): string | null {
  return splitAtFocus(term, focus)?.focus ?? null
}
