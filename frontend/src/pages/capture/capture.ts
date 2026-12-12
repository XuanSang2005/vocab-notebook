import { WORD_LIMITS } from '../../types/word.ts'
import { sentenceAround } from './bookmarklet.ts'

/**
 * What the capture page (/app/capture) was sent, made ready for the "New word" pop-up.
 *
 * Two senders use the page:
 * - the bookmarklet: `term` (the selected words), `context` (the sentence around them), `url`
 *   and `title` of the page;
 * - the phone's or computer's "Share" menu, through the app's share target: `text`, `title`
 *   and `url`. Apps fill these in their own ways: `text` may be the selected words, a whole
 *   sentence, the page's address, or words followed by the address.
 */
export interface Capture {
  /** The word or phrase, cleaned up. Empty when none could be told apart. */
  term: string
  /** A sentence that uses the term, for the "Example" field. Empty when there is none. */
  example: string
  /** The page the word was found on (http or https only), or null. */
  sourceUrl: string | null
  /** That page's title, or null. */
  sourceTitle: string | null
}

/** The longest selection still taken as a word or phrase: longer ones are a sentence. */
const TERM_WORDS_MAX = 6

const WEB_ADDRESS = /\bhttps?:\/\/[^\s<>"“”]+/gi

/** `text` with runs of white space made one space, and trimmed. */
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Each opening quote or bracket, with the one that closes it. */
const PAIRS: Record<string, string> = {
  '"': '"',
  "'": "'",
  '“': '”',
  '‘': '’',
  '«': '»',
  '(': ')',
  '[': ']',
}

/** `text` without the pair of quotes or brackets around it ("…", “…”, (…)), if it has one. */
const unquote = (text: string) =>
  text.length > 1 && PAIRS[text[0]] === text[text.length - 1] ? text.slice(1, -1).trim() : text

/** `address` when it is a web page's address (http or https), else null. */
export function webAddress(address: string | null | undefined): string | null {
  if (!address) return null
  try {
    const url = new URL(address.trim())
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

/**
 * Whether `term`, written with capitals, should keep them: a name such as "London" or
 * "New York", an acronym such as "NASA", or a word like "iPhone". A single capitalised word is
 * kept only when `context` shows it capitalised in the middle of a sentence, so the first word
 * of a sentence ("Serendipity struck.") is still written in lower case.
 */
export function looksLikeProperNoun(term: string, context = ''): boolean {
  if (!/\p{Lu}/u.test(term)) return false
  const words = term.split(' ')
  // A capital after a word's first letter: NASA, iPhone, McDonald.
  if (words.some((word) => /.\p{Lu}/u.test(word))) return true
  if (!words.every((word) => /^\P{L}*\p{Lu}/u.test(word))) return false
  if (words.length > 1) return true

  for (let at = context.indexOf(term); at !== -1; at = context.indexOf(term, at + 1)) {
    const before = context.slice(0, at).trimEnd()
    if (before !== '' && !/[.!?…:;"“‘'(\-–—]$/.test(before)) return true
  }
  return false
}

/**
 * The selected words as a term: white space tidied, the quotes and punctuation around them
 * dropped ("“petrichor,”" becomes "petrichor"), and lower case unless it looks like a proper
 * noun (see `looksLikeProperNoun`).
 */
export function cleanTerm(selection: string, context = ''): string {
  const term = tidy(selection).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
  return looksLikeProperNoun(term, context) ? term : term.toLowerCase()
}

/** Whether a piece of shared text is short enough to be the word itself rather than a sentence. */
function isTermLike(text: string): boolean {
  if (text === '' || text.length > WORD_LIMITS.termMax) return false
  const words = text.split(' ').length
  if (words > TERM_WORDS_MAX) return false
  // A full stop (or ! or ?) between words means sentences.
  if (/[.!?…]\s/.test(text)) return false
  // So do a few words with a comma, or with a full stop at the end ("It was over.").
  return words < 4 || !/,|[.!?…]$/.test(text)
}

/**
 * The example for `term` taken from `context`: the sentence of `context` that holds the term,
 * if it fits the example's limit. Empty when the term is not in it. With no term, the whole
 * context, if it fits.
 */
export function exampleFrom(context: string, term: string): string {
  const text = tidy(context)
  if (text === '') return ''
  if (term === '') return text.length <= WORD_LIMITS.exampleMax ? text : ''

  const at = text.toLowerCase().indexOf(term.toLowerCase())
  if (at === -1) return ''
  const sentence = unquote(sentenceAround(text, at, at + term.length, WORD_LIMITS.exampleMax))
  return sentence.length <= WORD_LIMITS.exampleMax ? sentence : ''
}

/** Reads the capture page's address (`term`, `context`, `text`, `title`, `url`). */
export function captureFromParams(params: URLSearchParams): Capture {
  const read = (name: string) => tidy(params.get(name) ?? '')
  const title = read('title')
  let selection = read('term')
  let context = read('context')
  const text = read('text')

  // A shared text often carries the page's address: use it, and keep only the words.
  const addressInText = text.match(WEB_ADDRESS)?.[0]
  const sourceUrl = webAddress(read('url')) ?? webAddress(addressInText)
  const words = unquote(tidy(text.replace(WEB_ADDRESS, ' ')))
  // Some apps send the page's title as the text: that is not a word from the page.
  if (words !== '' && words !== title) {
    if (selection === '' && isTermLike(words)) selection = words
    else if (context === '') context = words
  }

  // A selection too long for a word is the sentence instead; the word can be typed.
  if (!isTermLike(unquote(selection))) {
    if (context === '') context = selection
    selection = ''
  }

  const term = cleanTerm(selection, context)
  return {
    term,
    example: exampleFrom(context, term),
    sourceUrl,
    sourceTitle: title || null,
  }
}

/**
 * The word's notes for where it was found: "From <title>: <address>", or the address alone
 * when the page had no title. The title is shortened when the whole would not fit the notes'
 * limit; an address too long even alone is left out. Empty when there is no address.
 */
export function sourceNote({ sourceUrl, sourceTitle }: Capture): string {
  if (!sourceUrl || sourceUrl.length > WORD_LIMITS.notesMax) return ''
  if (!sourceTitle) return sourceUrl

  const room = WORD_LIMITS.notesMax - `From : ${sourceUrl}`.length
  if (room < 1) return sourceUrl
  const title = sourceTitle.length <= room ? sourceTitle : `${sourceTitle.slice(0, room - 1)}…`
  return `From ${title}: ${sourceUrl}`
}
