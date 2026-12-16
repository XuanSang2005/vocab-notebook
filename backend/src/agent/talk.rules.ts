import { countCharacters } from '../validation/max-characters.decorator'
import { ASKED_LIMITS, mentionsTerm, readAsked } from './answer.rules'

/**
 * "Talk with Penny": the AI helper asks a short series of questions, each to be answered with
 * two or three of the learner's due words, and grades each answer word by word. Answering a
 * real question makes the learner produce their phrases in sentences of their own, which is
 * what they most want to practise, and one answer reviews several words.
 *
 * The AI names the words of each question by their number in the request (1, 2, …), as in
 * the story; the server maps them back to ids. Its answers are checked strictly: a set of
 * questions that leaves out a word, gives one to two questions, names a word not asked about,
 * or writes a word out in a question is not shown (the route asks once more). A grade that
 * does not judge every word of its question exactly once cannot be used either.
 */

export const TALK_LIMITS = {
  /** How many words one talk reviews: two questions at least, four at most. */
  wordsMin: 4,
  wordsMax: 8,
  /** How many words one question asks to use: enough for a real answer, few enough to fit. */
  questionWordsMin: 2,
  questionWordsMax: 3,
  /** The most questions in one talk (wordsMax words, questionWordsMin each). */
  questionsMax: 4,
  /** The most characters in a question (see answer.rules.ts). */
  questionMax: ASKED_LIMITS.questionMax,
  /** The most characters in Penny's sample answer, and in her better version of an answer. */
  sampleMax: 500,
  /** The most characters in the learner's answer: two or three sentences, with room. */
  answerMax: 500,
  /** The most characters in a note on one word, and in the note on the whole answer. */
  noteMax: 300,
  /** How many times the route asks the AI for questions before it gives up. */
  attempts: 2,
}

/** The messages the talk routes answer with. */
export const TALK_MESSAGES = {
  wordIdsRequired: 'Choose the words to talk about (wordIds).',
  wordIdsNotList: 'The words (wordIds) must be a list.',
  wordIdsTooFew: `A talk needs at least ${TALK_LIMITS.wordsMin} words.`,
  wordIdsTooMany: `A talk can use at most ${TALK_LIMITS.wordsMax} words.`,
  gradeWordIdsTooFew: 'An answer is graded for at least one word.',
  gradeWordIdsTooMany: `An answer is graded for at most ${TALK_LIMITS.questionWordsMax} words.`,
  wordIdsNotUnique: 'Each word can be asked about only once.',
  wordIdNotUuid: 'Each word must be given by its id.',
  wordNotFound: 'Word not found.',
  questionRequired: 'Send the question that was answered.',
  questionNotText: 'The question must be text.',
  questionTooLong: `The question must be at most ${TALK_LIMITS.questionMax} characters.`,
  answerRequired: 'Write an answer first.',
  answerNotText: 'The answer must be text.',
  answerTooLong: `The answer must be at most ${TALK_LIMITS.answerMax} characters.`,
  /** 502: the AI answered, twice, but never with questions that could be shown. */
  badTalk:
    'Penny could not think of good questions for these words. Try again, or review them as usual.',
  /** 502: the AI answered, but not with a grade that could be used. */
  badGrade: 'Penny could not grade this answer. Try again in a moment.',
  /** 422: the AI declined. */
  declined: 'Penny cannot talk about these words.',
  gradeDeclined: 'Penny cannot grade that answer.',
}

/** A word as a talk needs it. */
export interface TalkWord {
  id: string
  term: string
}

/** One question of a talk, as POST /api/agent/talk sends it. */
export interface TalkQuestion {
  /** The question, in English. It writes out none of the words. */
  question: string
  /** The words the answer should use (two or three), in the order Penny gave them. */
  wordIds: string[]
  /** A short answer that uses each of the words, shown after the learner's. */
  sample: string
}

/** A talk: its questions, in the order to ask them. Every word is in exactly one. */
export interface Talk {
  questions: TalkQuestion[]
}

/** How one word was used in an answer: right, right but for a small slip, or wrong or missing. */
export const WORD_VERDICTS = ['correct', 'minor', 'wrong'] as const
export type WordVerdict = (typeof WORD_VERDICTS)[number]

/** How Penny judged an answer, word by word, as POST /api/agent/talk/grade sends it. */
export interface TalkGrade {
  /** One per word asked about, in the order asked. */
  words: Array<{
    wordId: string
    verdict: WordVerdict
    /** One short sentence, in Vietnamese, on how the word was used. */
    note: string
  }>
  /** One or two short sentences, in Vietnamese, on the answer as a whole. */
  feedback: string
  /** The answer put right or made more natural, using every word. Empty when it needs nothing. */
  better: string
}

/** Text from the AI trimmed to one line, or empty when it is not text or longer than `max`. */
function clean(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  const text = value.trim().replace(/\s+/gu, ' ')
  return countCharacters(text) <= max ? text : ''
}

/** Text as it is compared: no difference of case, spacing or how accents are stored. */
function normalise(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase()
}

/** Parses the AI's JSON into an object, or null. */
function parseObject(json: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(json)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/**
 * The word numbers of one question as places in `words` (0-based), or null when they are not
 * two or three different numbers of words asked about.
 */
function readNumbers(raw: unknown, count: number): number[] | null {
  if (!Array.isArray(raw)) return null
  const places = raw.map((number) =>
    typeof number === 'number' && Number.isInteger(number) && number >= 1 && number <= count
      ? number - 1
      : null,
  )
  if (places.some((place) => place === null)) return null
  const unique = new Set(places as number[])
  if (unique.size !== places.length) return null
  if (unique.size < TALK_LIMITS.questionWordsMin || unique.size > TALK_LIMITS.questionWordsMax) {
    return null
  }
  return [...unique]
}

/**
 * Reads the AI's answer to a talk request, or null when it breaks a rule (see the top of this
 * file). `words` are the words asked about, in the order they were numbered.
 */
export function readTalk(json: string, words: readonly TalkWord[]): Talk | null {
  const parsed = parseObject(json)
  const raw = parsed?.questions
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > TALK_LIMITS.questionsMax) {
    return null
  }

  const used = new Set<number>()
  const questions: TalkQuestion[] = []
  for (const entry of raw as unknown[]) {
    if (typeof entry !== 'object' || entry === null) return null
    const fields = entry as Record<string, unknown>
    const question = readAsked(fields.question)
    const places = readNumbers(fields.words, words.length)
    const sample = clean(fields.sample, TALK_LIMITS.sampleMax)
    if (question === null || places === null || sample === '') return null
    // Every word in exactly one question: each word gets one answer, so one rating.
    if (places.some((place) => used.has(place))) return null
    // A question that writes out any of the words (its own or another question's) gives it away.
    if (words.some((word) => mentionsTerm(question, word.term))) return null
    for (const place of places) used.add(place)
    questions.push({ question, wordIds: places.map((place) => words[place]!.id), sample })
  }
  return used.size === words.length ? { questions } : null
}

/**
 * Reads the AI's answer to a grading request, or null when it cannot be used: every word asked
 * about judged exactly once, with a known verdict and a note, and a note on the whole answer.
 * `words` are the words asked about, in the order they were numbered; `answer` is the
 * learner's, so a "better" version that only repeats it is dropped.
 */
export function readTalkGrade(
  json: string,
  words: readonly TalkWord[],
  answer: string,
): TalkGrade | null {
  const parsed = parseObject(json)
  if (parsed === null || !Array.isArray(parsed.words)) return null

  const judged = new Map<number, { verdict: WordVerdict; note: string }>()
  for (const entry of parsed.words as unknown[]) {
    if (typeof entry !== 'object' || entry === null) return null
    const { number, verdict, note: rawNote } = entry as Record<string, unknown>
    if (typeof number !== 'number' || !Number.isInteger(number)) return null
    if (number < 1 || number > words.length || judged.has(number - 1)) return null
    if (typeof verdict !== 'string' || !(WORD_VERDICTS as readonly string[]).includes(verdict)) {
      return null
    }
    const note = clean(rawNote, TALK_LIMITS.noteMax)
    if (note === '') return null
    judged.set(number - 1, { verdict: verdict as WordVerdict, note })
  }
  if (judged.size !== words.length) return null

  const feedback = clean(parsed.feedback, TALK_LIMITS.noteMax)
  if (feedback === '') return null
  const better = clean(parsed.better, TALK_LIMITS.sampleMax)

  return {
    words: words.map((word, place) => ({ wordId: word.id, ...judged.get(place)! })),
    feedback,
    better: normalise(better) === normalise(answer) ? '' : better,
  }
}
