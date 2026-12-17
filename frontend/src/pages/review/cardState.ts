import { gapAnswer, gappedText } from './focus.ts'
import { hintAt, hintLevels } from './hints.ts'
import type { Question, Response } from './quiz.ts'
import { spellingDiff, type Segment } from './spelling.ts'

/** What the question card shows, worked out from the question and how it was answered. */

/** How many words `text` has. */
export function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length
}

/** The faint text in the box a typed answer goes into. */
export function typedPlaceholder(question: Question): string {
  if (question.kind === 'listen-type') return 'Type what you hear'
  const gapped = gappedText(question)
  if (gapped === null) return 'Type the word'
  return wordCount(gapped.answer) > 1 ? 'Type the missing words' : 'Type the missing word'
}

/**
 * The hint on a gap after `hints` presses of "Hint" (null while there is none), and whether
 * another press shows more. Penny's gaps show the first letters from the start; the others
 * only once asked for.
 */
export function hintFor(
  question: Question,
  hints: number,
): { hint: string | null; moreHints: boolean } {
  const gap = gapAnswer(question)
  if (gap === null) return { hint: null, moreHints: false }
  const freeLevel = question.kind === 'context-blank' ? 0 : -1
  const level = freeLevel + hints
  return {
    hint: level >= 0 ? hintAt(gap, level) : null,
    moreHints: level < hintLevels(gap) - 1,
  }
}

/**
 * For a typed answer with a small slip: the letters that were off, in what the gap holds (or
 * the term) and in the answer. Against the whole phrase when more words were typed than the
 * gap holds ("met hygiene standrds"). `inGap` says whether the letters can be marked inside
 * the gap of the sentence shown.
 */
export function slipDiff(
  question: Question,
  given: string,
): { term: Segment[]; answer: Segment[]; inGap: boolean } {
  const { word } = question
  const gapped = gappedText(question)
  const target =
    gapped && wordCount(given) > wordCount(gapped.answer)
      ? gapped.parts.join(gapped.answer)
      : (gapped?.answer ?? word.term)
  return {
    ...spellingDiff(given, { ...word, term: target }),
    inGap: gapped !== null && target === gapped.answer,
  }
}

/** The line that says how the answer went. */
export function verdictText({
  given,
  correct,
  slip,
  hinted,
}: {
  given: Response
  correct: boolean
  /** Right, with a small spelling slip. */
  slip: boolean
  /** Right, found with a hint. */
  hinted: boolean
}): string {
  if (slip) return 'Almost! Watch the spelling:'
  if (hinted) return 'Correct, with a hint'
  if (correct) return 'Correct!'
  return given === '' ? 'Here is the answer' : 'Not quite'
}
