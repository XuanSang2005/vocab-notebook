/**
 * A word's key words (`focus`): the part of its term a learner most needs to remember. Most
 * entries of a notebook are phrases ("meet hygiene standards", "a clear career path"), and
 * what is hard about a phrase is usually one part of it: the partner verb ("meet", not
 * "reach"), the adjective ("clear"), the preposition ("credit for"). Review gaps ask only for
 * that part and leave the rest of the phrase in the sentence.
 *
 * The focus is a run of one to three words of the term, side by side, as the term writes them.
 * The server checks and stores it with `focusInTerm`; the app cuts the term around it with
 * `splitAtFocus`. Both live here so the two can never read key words differently.
 */

/** The most words key words may have: more than that is most of the phrase again. */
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

/**
 * `focus` as the term writes it ("Meet" in "meet hygiene standards" gives "meet"), or null
 * when it is not key words of the term (see `splitAtFocus`).
 */
export function focusInTerm(term: string, focus: string): string | null {
  return splitAtFocus(term, focus)?.focus ?? null
}
