/**
 * Hints, step by step, for a typed gap: each press of "Hint" shows a little more of the answer.
 *
 * - Level 0 is the first letter of each word ("m… h… s…"), which some questions show from the
 *   start.
 * - In an answer of several words, each level after that shows one more whole word ("meet h…
 *   s…"). The last word is never shown: that would be the answer.
 * - In an answer of one word, each level shows one more letter, up to half the word ("me…" for
 *   "meet", "hyg…" for "hygiene"), so the learner still has to recall the rest.
 *
 * A right answer after any hint counts as known but not easily: it is reported like a small
 * spelling slip, so spaced repetition rates it Hard at most (see QuestionCard).
 */

/** The words of `answer`, split at spaces. */
function wordsOf(answer: string): string[] {
  return answer.trim().split(/\s+/u).filter(Boolean)
}

/** How many levels of hint `answer` has (at least one: its first letters). */
export function hintLevels(answer: string): number {
  const words = wordsOf(answer)
  if (words.length > 1) return words.length
  const letters = Array.from(words[0] ?? '').length
  return Math.max(1, Math.floor(letters / 2))
}

/** The hint of `level` (from 0; past the last level, the last) for `answer`. */
export function hintAt(answer: string, level: number): string {
  const words = wordsOf(answer)
  const shown = Math.min(Math.max(level, 0), hintLevels(answer) - 1)
  if (words.length > 1) {
    return words
      .map((word, index) => (index < shown ? word : `${Array.from(word)[0] ?? ''}…`))
      .join(' ')
  }
  return `${Array.from(words[0] ?? '')
    .slice(0, shown + 1)
    .join('')}…`
}
