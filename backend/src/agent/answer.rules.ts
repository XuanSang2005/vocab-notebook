import { countCharacters } from '../validation/max-characters.decorator'
import { patternParts } from './term-pattern'

/**
 * Questions Penny asks the learner, to be answered with their words: one word at a time in the
 * usual review (`answer-question`, see practice.rules.ts) and a few at a time in "Talk with
 * Penny" (talk.rules.ts). What both need: a question that reads as one, and that does not
 * already hold the words the answer should bring in.
 */

export const ASKED_LIMITS = {
  /** The fewest and most characters in a question: one short, natural question. */
  questionMin: 10,
  questionMax: 200,
}

/** Curly quotes and the like read as ', dashes as a space (as in story.rules.ts). */
const APOSTROPHES = /[‘’‛ʼ`´′]/gu
const DASHES = /[-‐‑‒–—−]/gu

/** Text as words are compared: no case, accents, dash or apostrophe differences, single spaces. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(APOSTROPHES, "'")
    .replace(DASHES, ' ')
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
}

/** `text` without a leading "to", "a", "an" or "the", unless that is all there is. */
function withoutLead(text: string): string {
  const rest = text.replace(/^(?:to|a|an|the) /u, '')
  return rest === '' ? text : rest
}

/**
 * Whether `text` writes out `term`: as whole words, ignoring case, accents and punctuation.
 * A pattern ("care more about A than B") counts as written out when its longest fixed part is
 * ("care more about"): its slots are filled with other words in any real sentence. A question
 * that holds the phrase gives the answer away: the learner only has to copy it.
 */
export function mentionsTerm(text: string, term: string): boolean {
  const parts = patternParts(term)
  const words = (part: string) => part.split(' ').length
  const longest = parts === null ? 0 : Math.max(...parts.map(words))
  const needles = (parts ?? [term])
    .filter((part) => parts === null || words(part) === longest)
    .map((part) => withoutLead(fold(part)))
    .filter((needle) => needle !== '')
  const haystack = ` ${fold(text)} `
  return needles.some((needle) => haystack.includes(` ${needle} `))
}

/**
 * A question from the AI, trimmed to one line, or null when it is not one: empty, too short
 * or too long, or not ending with a question mark (a statement or an instruction reads
 * oddly where Penny is asking something).
 */
export function readAsked(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const question = value.trim().replace(/\s+/gu, ' ')
  const length = countCharacters(question)
  if (length < ASKED_LIMITS.questionMin || length > ASKED_LIMITS.questionMax) return null
  return question.endsWith('?') ? question : null
}
