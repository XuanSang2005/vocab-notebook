import type { PartOfSpeech } from '../types/word.ts'
import { json, request } from './http.ts'

/** One turn of the conversation with the helper, oldest first. */
export interface AgentMessage {
  role: 'user' | 'assistant'
  content: string
}

/**
 * Whether the helper is wired to a real AI. While this is false the chat window shows a
 * "not connected" note and words are saved without being proof-read.
 *
 * The backend routes are POST /api/agent/chat and POST /api/agent/check-word. The AI key
 * lives only on the backend (backend/.env); the browser never talks to the AI directly.
 */
export const AGENT_CONNECTED = true

/**
 * Sends the conversation so far and resolves with the helper's reply.
 * Rejects with an `ApiError` whose message can be shown to the user.
 */
export async function askAgent(messages: AgentMessage[]): Promise<string> {
  if (AGENT_CONNECTED) {
    const answer = await request<{ reply: string }>('/api/agent/chat', json('POST', { messages }))
    return answer.reply
  }

  // Stand-in until the backend route exists: a short pause, then an honest canned answer.
  await new Promise((resolve) => setTimeout(resolve, 900))
  const question = messages.findLast((message) => message.role === 'user')?.content ?? ''
  return `I am not connected to an AI yet, so I cannot really answer “${question}”. Once I am plugged in, I will explain words, write example sentences and quiz you.`
}

/** The parts of a word the helper proof-reads. */
export type CheckedField = 'term' | 'meaning' | 'example'

/** One correction the helper proposes for a word that is about to be saved. */
export interface WordIssue {
  field: CheckedField
  /** The whole field, corrected. */
  suggestion: string
  /** One short sentence saying what was changed. */
  note: string
}

/** How long a word check may take before the word is saved without it, in milliseconds. */
const CHECK_TIMEOUT = 8000

/**
 * Asks the helper to proof-read a word before it is saved. Resolves with the corrections it
 * proposes; an empty list means the word is fine. Rejects if the helper cannot be reached or
 * takes too long, in which case the caller should simply save.
 */
export async function checkWord(word: {
  term: string
  meaning: string
  example: string | null
}): Promise<WordIssue[]> {
  const answer = await request<{ issues: WordIssue[] }>('/api/agent/check-word', {
    ...json('POST', word),
    signal: AbortSignal.timeout(CHECK_TIMEOUT),
  })
  return answer.issues
}

/** What the learner has already written for a word; Penny keeps to the sense it shows. */
export interface FillWordContext {
  meaning?: string | null
  example?: string | null
  partOfSpeech?: PartOfSpeech | null
}

/** What Penny proposes for a new word, for the learner to check before saving. */
export interface WordFill {
  /** The meaning in Vietnamese, short like a learner's dictionary. */
  meaningVi: string
  /** One natural English sentence (B1 to B2) that uses the term. */
  example: string
  /** IPA between slashes, for example "/ˈæp.əl/". May be empty when Penny gave none. */
  ipa: string
  partOfSpeech: PartOfSpeech
  /** Other common meanings, short Vietnamese glosses. Left out when there are none. */
  alternatives?: string[]
  /**
   * For a phrase, its key words (see types/focus.ts), as the term writes them. Left out for a
   * single word, and when Penny had none that fit.
   */
  focus?: string
}

/**
 * Asks Penny to fill in a word from its term (POST /api/agent/fill-word). Rejects with an
 * `ApiError` whose message can be shown to the user: status 422 when the term does not look
 * like an English word or phrase, 502 or 503 when the helper cannot answer, 429 when the learner
 * has used Penny up for the day, 400 for a bad term.
 */
export function fillWord(term: string, context?: FillWordContext): Promise<WordFill> {
  return request<WordFill>(
    '/api/agent/fill-word',
    json('POST', context === undefined ? { term } : { term, context }),
  )
}

/**
 * The review questions Penny writes beforehand: a new sentence with the word left out, three
 * sentences to pick the good one from, a Vietnamese sentence to translate, and a question to
 * answer with the word.
 */
export type WrittenKind = 'context-blank' | 'pick-usage' | 'translate' | 'answer-question'

/** One question Penny wrote, as POST /api/agent/practice-questions sends it. */
export type WrittenQuestion =
  | {
      wordId: string
      kind: 'context-blank'
      /** The sentence cut at each place the word stands: the gaps go between the parts. */
      parts: string[]
      /** The word as the sentence uses it, for example "kept up with". */
      answer: string
    }
  | {
      wordId: string
      kind: 'pick-usage'
      /** Three sentences, in the order to show them, each with a note (in Vietnamese) on why it is right or wrong. */
      options: Array<{ sentence: string; note: string }>
      /** The place of the good sentence in `options`. */
      answer: number
    }
  | {
      wordId: string
      kind: 'translate'
      /** The sentence to put into English. */
      vietnamese: string
      /** A good translation that uses the word, shown once the learner has answered. */
      reference: string
    }
  | {
      wordId: string
      kind: 'answer-question'
      /** The question to answer, in English. It does not give the word away. */
      question: string
      /** A short answer that uses the word, shown once the learner has answered. */
      sample: string
    }

/** How long writing a few questions may take before the review asks other kinds instead. */
const QUESTIONS_TIMEOUT = 30_000

/**
 * Asks Penny to write review questions about a few words (at most 8). Resolves with those it
 * wrote, which may be fewer than asked; rejects with an `ApiError` when it cannot answer.
 */
export async function practiceQuestions(
  items: Array<{ wordId: string; kind: WrittenKind }>,
): Promise<WrittenQuestion[]> {
  const answer = await request<{ questions: WrittenQuestion[] }>('/api/agent/practice-questions', {
    ...json('POST', { items }),
    signal: AbortSignal.timeout(QUESTIONS_TIMEOUT),
  })
  return answer.questions
}

/** The kinds of question where the learner writes a sentence and Penny grades it. */
export type GradedKind = 'translate' | 'write-sentence' | 'answer-question'

/** How Penny judged a sentence: right, right but for a small slip, or wrong. */
export interface SentenceGrade {
  verdict: 'correct' | 'minor' | 'wrong'
  /** One or two short sentences, in Vietnamese. */
  feedback: string
  /** The sentence put right or made more natural; empty when it needs nothing. */
  better: string
}

/** How long grading a sentence may take before the learner is offered to judge it themselves. */
const GRADE_TIMEOUT = 25_000

/**
 * Asks Penny to grade a sentence the learner wrote with one of their words. `source` is the
 * Vietnamese sentence of a translation, or the question an answer answers. Rejects with an
 * `ApiError` when it cannot answer.
 */
export function gradeSentence(input: {
  wordId: string
  kind: GradedKind
  answer: string
  source?: string
}): Promise<SentenceGrade> {
  return request<SentenceGrade>('/api/agent/grade-sentence', {
    ...json('POST', input),
    signal: AbortSignal.timeout(GRADE_TIMEOUT),
  })
}
