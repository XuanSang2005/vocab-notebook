import type { PartOfSpeech } from '../types/word.ts'
import { json, request } from './http.ts'

/** One piece of a word, such as `bene-` meaning "tốt". */
export interface WordPart {
  /** As it is spelled in the word, with a hyphen where it joins the rest: "bene-", "-ion". */
  part: string
  /** What it means, in Vietnamese. */
  meaning: string
}

/** What Penny suggests to help the learner remember a word. Any part may be empty. */
export interface MemoryAid {
  /** A sound-alike or a vivid picture, usually in Vietnamese. Empty when she had none. */
  mnemonic: string
  /** The word's real parts, in order. Empty when it has no clear ones (she never makes them up). */
  parts: WordPart[]
  /** Common word partners, such as "make a decision". */
  collocations: string[]
}

/** What Penny is told about the word: the term, and whatever the learner knows so far. */
export interface MemoryAidRequest {
  term: string
  meaning?: string | null
  partOfSpeech?: PartOfSpeech | null
  example?: string | null
}

/** How long thinking up a memory aid may take before the learner is told to try again. */
const MEMORY_AID_TIMEOUT = 25_000

/**
 * Asks Penny for memory aids for a word (POST /api/agent/memory-aid). Lives in its own file,
 * next to agent.ts, so the tests that fake agent.ts keep working without knowing about it.
 * Rejects with an `ApiError` whose message can be shown to the user: 422 when the term does
 * not look like an English word or phrase, 502 or 503 when the helper cannot answer, 429 when
 * the learner has used Penny up for the day.
 */
export function suggestMemoryAid(word: MemoryAidRequest): Promise<MemoryAid> {
  return request<MemoryAid>('/api/agent/memory-aid', {
    ...json('POST', word),
    signal: AbortSignal.timeout(MEMORY_AID_TIMEOUT),
  })
}
