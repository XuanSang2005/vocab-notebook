import { countCharacters } from '../validation/max-characters.decorator'
import { patternParts } from './term-pattern'

/**
 * Review with a short story: the AI helper writes a passage of about 80 words that uses each
 * of a few due words once, and the learner fills the gaps. Meeting words in a story sticks
 * better than isolated sentences, and one passage reviews several words at once.
 *
 * The AI marks each word where it stands as `{{n|form}}`: `n` is the word's number in the
 * request (1, 2, …) and `form` the word exactly as the passage uses it ("affected" for
 * "affect"). Numbers rather than ids, because short markers are what a model copies reliably;
 * the server maps them back to the ids it was asked about.
 *
 * Everything here is checked strictly: a passage that misses a word, uses one twice, gives a
 * word away outside its gap, or is far from the length asked for is not shown at all. A
 * broken passage would teach the wrong thing, while a missing one only means the learner
 * takes the usual review (the route tries the AI once more first).
 */

export const STORY_LIMITS = {
  /** How many words one story reviews: enough to be worth it, few enough to fit 80 words. */
  wordsMin: 4,
  wordsMax: 6,
  /** The passage's length in words. About 80 is asked for; these bounds only catch failures. */
  passageWordsMin: 50,
  passageWordsMax: 130,
  /** The most characters in a passage, markers left out. */
  passageCharsMax: 1200,
  /** Comprehension questions kept: they check the story was understood, not the words. */
  questionsMax: 2,
  /** How many wrong options a comprehension question has (with the right one, three). */
  wrongOptions: 2,
  /** The most characters in a question, and in one of its options. */
  questionMax: 200,
  optionMax: 160,
  /** How many times the route asks the AI before it gives up on a story. */
  attempts: 2,
}

/** The messages the story route answers with. */
export const STORY_MESSAGES = {
  wordIdsRequired: 'Choose the words for the story (wordIds).',
  wordIdsNotList: 'The words (wordIds) must be a list.',
  wordIdsTooFew: `A story needs at least ${STORY_LIMITS.wordsMin} words.`,
  wordIdsTooMany: `A story can use at most ${STORY_LIMITS.wordsMax} words.`,
  wordIdsNotUnique: 'Each word can be in the story only once.',
  wordIdNotUuid: 'Each word must be given by its id.',
  wordNotFound: 'Word not found.',
  /** 502: the AI answered, twice, but never with a passage that could be shown. */
  badStory: 'Penny could not write a story with these words. Try again, or review them as usual.',
  /** 422: the AI declined. */
  declined: 'Penny cannot write a story with these words.',
}

/** A word as the story needs it. */
export interface StoryWord {
  id: string
  term: string
  /** The word's key words, when it has some: its gap holds only them (see `fitsGap`). */
  focus?: string | null
}

/** One stretch of the passage: plain text, or the gap where one of the words stands. */
export type StorySegment =
  | { type: 'text'; text: string }
  | {
      type: 'blank'
      wordId: string
      /** The word exactly as the passage uses it, for example "affected" for "affect". */
      answer: string
    }

/** A multiple-choice question about what happens in the story. Not graded into reviews. */
export interface ComprehensionQuestion {
  question: string
  /** Three options, in the order to show them. */
  options: string[]
  /** The place of the right option in `options`. */
  answer: number
}

/** A story as POST /api/agent/story sends it. */
export interface Story {
  segments: StorySegment[]
  questions: ComprehensionQuestion[]
}

/** `{{n|form}}`, spaces allowed inside. The form cannot hold braces or a bar. */
const MARKER = /\{\{\s*(\d+)\s*\|([^{}|]*)\}\}/gu

/** Curly quotes and the like read as ', dashes as a space (see spelling.ts in the frontend). */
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
    .replace(/\s+/gu, ' ')
    .trim()
}

/** `text` without a leading "to", "a", "an" or "the", unless that is all there is. */
function withoutLead(text: string): string {
  const rest = text.replace(/^(?:to|a|an|the) /u, '')
  return rest === '' ? text : rest
}

/** Letters to add, drop or change to turn `a` into `b` (Levenshtein). */
function editDistance(a: string, b: string): number {
  const x = Array.from(a)
  const y = Array.from(b)
  let previous = Array.from({ length: y.length + 1 }, (_, j) => j)
  for (let i = 1; i <= x.length; i++) {
    const row = [i]
    for (let j = 1; j <= y.length; j++) {
      row[j] = Math.min(
        previous[j]! + 1,
        row[j - 1]! + 1,
        previous[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1),
      )
    }
    previous = row
  }
  return previous[y.length]!
}

/**
 * Whether one word of a form could be the matching word of the term inflected: same first
 * letter, and either the term's stem with a short ending ("carr" + "ied", "ru" + "nning") or
 * only a few letters changed ("keep" / "kept", "analysis" / "analyses").
 */
function isWordFormOf(form: string, term: string): boolean {
  const f = Array.from(form)
  const t = Array.from(term)
  if (f.length === 0 || f[0] !== t[0]) return false
  const stem = t.slice(0, Math.max(1, t.length - 1)).join('')
  if (form.startsWith(stem) && f.length <= t.length + 4) return true
  return editDistance(form, term) <= Math.max(2, Math.ceil(t.length / 3))
}

/**
 * Whether `form`, as the passage uses it, is the term inflected ("affected" for "affect",
 * "kept up with" for "keep up with") rather than another word. The learner types the term,
 * and the gap is checked against the form, so a synonym in its place could not be answered.
 * A heuristic, not a dictionary: irregular forms that share little with the word ("went" for
 * "go") are turned away, and the prompt asks the AI to avoid them.
 */
export function isFormOf(form: string, term: string): boolean {
  const formWords = withoutLead(fold(form)).split(' ')
  const termWords = withoutLead(fold(term)).split(' ')
  if (formWords.join('') === '' || formWords.length !== termWords.length) return false
  return formWords.every((word, index) => isWordFormOf(word, termWords[index]!))
}

/**
 * Whether `form` can be a gap for `term`: a form of the term, or, when the term is a pattern
 * ("care more about A than B"), a form of its longest fixed part ("cares more about"). The
 * words put in the slots stay in the text around the gap: they are the sentence's own, so no
 * learner could type them. A shorter fixed part ("than") is turned away, as it tests nothing.
 */
export function fitsTerm(form: string, term: string): boolean {
  const parts = patternParts(term)
  if (parts === null) return isFormOf(form, term)
  const words = (part: string) => part.split(' ').length
  const longest = Math.max(...parts.map(words))
  return parts.some((part) => words(part) === longest && isFormOf(form, part))
}

/**
 * Whether `form` can be the gap of `word` in a story: a form of its key words when it has some
 * ("met" for "meet" in "meet hygiene standards", the rest of the phrase left around the gap),
 * else a form of the term as `fitsTerm` says.
 */
export function fitsGap(form: string, word: StoryWord): boolean {
  return word.focus ? isFormOf(form, word.focus) : fitsTerm(form, word.term)
}

/** A pattern that finds `phrase` as whole words in folded text. */
function wholeWords(phrase: string): RegExp {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u')
}

/** Text from the AI trimmed, with runs of spaces made one; empty when it is not text. */
function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : ''
}

/** A copy of `items` in random order. */
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items]
  for (let last = copy.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1))
    ;[copy[last], copy[other]] = [copy[other]!, copy[last]!]
  }
  return copy
}

/**
 * The passage cut into text and blanks, or null when it breaks a rule (see the top of this
 * file). `words` are the words asked for, in the order they were numbered.
 */
function readPassage(raw: unknown, words: readonly StoryWord[]): StorySegment[] | null {
  if (typeof raw !== 'string') return null
  // One paragraph: line breaks from the model are only spacing.
  const passage = raw.replace(/\s+/gu, ' ').trim()

  const segments: StorySegment[] = []
  const used = new Set<number>()
  let rest = 0
  for (const match of passage.matchAll(MARKER)) {
    const number = Number(match[1])
    const answer = match[2]!.trim()
    const word = words[number - 1]
    if (!word || used.has(number) || answer === '' || !fitsGap(answer, word)) return null
    used.add(number)
    const before = passage.slice(rest, match.index)
    if (before !== '') segments.push({ type: 'text', text: before })
    segments.push({ type: 'blank', wordId: word.id, answer })
    rest = match.index + match[0].length
  }
  const after = passage.slice(rest)
  if (after !== '') segments.push({ type: 'text', text: after })

  // Every word exactly once.
  if (used.size !== words.length) return null

  const texts = segments.flatMap((segment) => (segment.type === 'text' ? [segment.text] : []))
  // A marker the model wrote wrongly ("{{4 giddy}}") would show as braces in the story.
  if (texts.some((text) => /[{}]/u.test(text))) return null

  // A word written out elsewhere too gives its gap away. Checked in each stretch on its own,
  // so the words on both sides of a gap are never read as one phrase.
  const plain = texts.map(fold)
  for (const segment of segments) {
    if (segment.type !== 'blank') continue
    const { term, focus } = words.find((word) => word.id === segment.wordId)!
    const forms = new Set([withoutLead(fold(term)), withoutLead(fold(segment.answer))])
    if (focus) forms.add(withoutLead(fold(focus)))
    for (const form of forms) {
      if (plain.some((text) => wholeWords(form).test(text))) return null
    }
  }

  const full = segments
    .map((segment) => (segment.type === 'text' ? segment.text : segment.answer))
    .join('')
  const wordCount = full.split(/\s+/u).filter(Boolean).length
  if (wordCount < STORY_LIMITS.passageWordsMin || wordCount > STORY_LIMITS.passageWordsMax) {
    return null
  }
  if (countCharacters(full) > STORY_LIMITS.passageCharsMax) return null
  return segments
}

/** One comprehension question as the app shows it, or null when it cannot be answered. */
function readQuestion(raw: unknown, random: () => number): ComprehensionQuestion | null {
  if (typeof raw !== 'object' || raw === null) return null
  const {
    question: rawQuestion,
    correct: rawCorrect,
    wrong: rawWrong,
  } = raw as Record<string, unknown>
  const question = clean(rawQuestion)
  const correct = clean(rawCorrect)
  const wrong = (Array.isArray(rawWrong) ? rawWrong : []).map(clean).filter(Boolean)
  const chosen = [correct, ...wrong.slice(0, STORY_LIMITS.wrongOptions)]
  if (question === '' || correct === '' || chosen.length < STORY_LIMITS.wrongOptions + 1) {
    return null
  }
  if (countCharacters(question) > STORY_LIMITS.questionMax) return null
  if (chosen.some((option) => countCharacters(option) > STORY_LIMITS.optionMax)) return null
  // Three different options, or the question cannot be answered.
  if (new Set(chosen.map(fold)).size < chosen.length) return null

  const options = shuffle(chosen, random)
  return { question, options, answer: options.indexOf(correct) }
}

/**
 * Reads the AI's answer to a story request. The API enforces its JSON shape, but the content
 * is still the model's: null when the passage cannot be shown (the route then asks again).
 * A comprehension question that cannot be answered is dropped on its own; the passage stays.
 */
export function readStory(
  json: string,
  words: readonly StoryWord[],
  random: () => number = Math.random,
): Story | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const { passage, questions } = parsed as Record<string, unknown>

  const segments = readPassage(passage, words)
  if (segments === null) return null

  const read = (Array.isArray(questions) ? questions : [])
    .map((question) => readQuestion(question, random))
    .filter((question): question is ComprehensionQuestion => question !== null)
  return { segments, questions: read.slice(0, STORY_LIMITS.questionsMax) }
}
