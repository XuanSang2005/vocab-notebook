import type { Question } from './quiz.ts'

/** What the cards of the review share: the words in their corner, and how text looks on them. */

/** What each kind of question asks for, written in the corner of the card. */
export const TASKS: Record<Question['kind'], string> = {
  'choose-meaning': 'pick the meaning',
  'type-term': 'type the word',
  'true-false': 'true or false?',
  'fill-blank': 'fill in the blank',
  'choose-term': 'pick the word',
  unscramble: 'unscramble the letters',
  'listen-type': 'listen and type',
  'context-blank': 'fill in the gap',
  'pick-usage': 'which sentence is right?',
  translate: 'translate into English',
  'write-sentence': 'write your own sentence',
  'answer-question': 'answer Penny’s question',
  pending: 'writing your question',
}

/**
 * The text a question asks about, a term or a meaning: the same size in every kind of
 * question, so the page does not jump between large and small from one card to the next.
 */
export const promptStyle =
  'font-display text-2xl leading-snug tracking-tight wrap-anywhere whitespace-pre-line md:text-3xl'

/** Text colours for a right and a wrong answer, dark enough to read on every paper colour. */
export const rightText = 'text-[#1d7a50]'
export const wrongText = 'text-[#b3261e]'

/** The first letter of each word of `text`, as a hint: "kept up with" gives "k… u… w…". */
export function firstLetters(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map((part) => `${Array.from(part)[0] ?? ''}…`)
    .join(' ')
}
