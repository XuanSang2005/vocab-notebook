import { splitAtFocus, type TermAroundFocus } from '../../types/focus.ts'
import type { Word } from '../../types/word.ts'
import type { Question } from './quiz.ts'
import { gradeTyped, type TypedGrade } from './spelling.ts'

/**
 * Gaps that ask only for a phrase's key words (`word.focus`, see types/focus.ts): "The café
 * failed to ____ hygiene standards." asks for "meet", not for the whole phrase. Most entries
 * of a notebook are phrases, and typing a whole phrase back from its first letters is far
 * harder than remembering the one part that matters. A word without key words is asked for
 * whole, as before.
 */

/** Escapes `text` for use inside a regular expression. */
function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * The term cut around its key words, or null when the word has none that fit its term, or
 * they are the whole term (nothing would be left around the gap).
 */
export function keyWordsOf(word: Pick<Word, 'term' | 'focus'>): TermAroundFocus | null {
  if (!word.focus) return null
  const split = splitAtFocus(word.term, word.focus)
  if (!split || (split.before.trim() === '' && split.after.trim() === '')) return null
  return split
}

/**
 * The learner's example with only the key words left out, and what goes in the gap (as the
 * example writes it), or null when that cannot be done:
 * - where the whole term stands in the example ("We must meet hygiene standards."), the key
 *   words inside it are left out ("We must ____ hygiene standards.");
 * - else, where the key words stand once, as whole words ("She gave me credit for it." for
 *   "give someone credit for"), they are left out there.
 */
export function blankKeyWords(
  example: string | null,
  word: Pick<Word, 'term' | 'focus'>,
): { parts: string[]; answer: string } | null {
  const split = keyWordsOf(word)
  if (!example || !split) return null
  const text = example.normalize('NFC')

  const around = (inner: string) => `(?<![\\p{L}\\p{N}])${inner}(?![\\p{L}\\p{N}])`
  const whole = new RegExp(
    around(`(${escape(split.before)})(${escape(split.focus)})(${escape(split.after)})`),
    'giu',
  )
  const matches = [...text.matchAll(whole)]
  if (matches.length > 0) {
    const parts: string[] = []
    let rest = 0
    for (const match of matches) {
      parts.push(text.slice(rest, match.index) + match[1])
      rest = match.index + match[1]!.length + match[2]!.length
    }
    parts.push(text.slice(rest))
    return { parts, answer: matches[0]![2]! }
  }

  const alone = [...text.matchAll(new RegExp(around(escape(split.focus)), 'giu'))]
  if (alone.length !== 1) return null
  const [match] = alone
  const at = match!.index
  return {
    parts: [text.slice(0, at), text.slice(at + match![0].length)],
    answer: match![0],
  }
}

/**
 * How a typed answer to a gap compares with `answer`, what the gap holds (the key words or the
 * whole term, in the form the sentence uses, for example "met"):
 * - the gap's words: as `gradeTyped` says (exact, or close for a spelling slip);
 * - the whole phrase with those words in it ("met hygiene standards"): the same, as typing
 *   more than the gap asked for is still knowing it;
 * - the key words or the term in another form ("meet" where the sentence needs "met"): right
 *   but for a slip, like a spelling mistake: the word is known, the grammar slipped.
 * `pool` is every word of the notebook, so another of them is never taken for a slip.
 */
export function gradeGap(
  response: string,
  word: Word,
  answer: string,
  pool: readonly Word[] = [],
): TypedGrade {
  const inPlace = gradeTyped(response, { ...word, term: answer }, pool)
  if (inPlace !== 'wrong') return inPlace

  const split = keyWordsOf(word)
  if (split) {
    const phrase = gradeTyped(
      response,
      { ...word, term: split.before + answer + split.after },
      pool,
    )
    if (phrase !== 'wrong') return phrase
    if (gradeTyped(response, { ...word, term: split.focus }, pool) !== 'wrong') return 'close'
  }
  return gradeTyped(response, word, pool) === 'wrong' ? 'wrong' : 'close'
}

/**
 * What the gap of a typed gap question holds, or null for other kinds:
 * - `context-blank`: the words Penny left out, as her sentence uses them;
 * - `fill-blank`: the key words left out of the example, or the whole term;
 * - `type-term`: the key words of a phrase that has some (the rest of it is shown around the
 *   gap), else the whole term.
 */
export function gapAnswer(question: Question): string | null {
  switch (question.kind) {
    case 'context-blank':
      return question.answer
    case 'fill-blank':
      return question.answer ?? question.word.term
    case 'type-term':
      return keyWordsOf(question.word)?.focus ?? question.word.term
    default:
      return null
  }
}

/**
 * The text around the gap of a question that shows one, cut where the gap goes, and what the
 * gap holds: Penny's sentence, the example with only the key words left out, or the phrase of
 * a `type-term` question with its key words left out ("____ hygiene standards"). Null for a
 * question whose gap is the whole term, or that has none.
 */
export function gappedText(question: Question): { parts: string[]; answer: string } | null {
  switch (question.kind) {
    case 'context-blank':
      return { parts: question.parts, answer: question.answer }
    case 'fill-blank':
      return question.answer === undefined
        ? null
        : { parts: question.parts, answer: question.answer }
    case 'type-term': {
      const split = keyWordsOf(question.word)
      return split ? { parts: [split.before, split.after], answer: split.focus } : null
    }
    default:
      return null
  }
}
