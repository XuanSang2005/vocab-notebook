import type { PartOfSpeech } from '../words/word.rules'

/** Limits for what the helper is sent. */
export const AGENT_LIMITS = {
  /** The most messages one request may carry. Only the newest ones are sent on to the AI. */
  messagesMax: 200,
  /** The most characters in one message. */
  messageMax: 4000,
  /** How many of the newest messages the AI is given: enough to follow the conversation. */
  messagesSent: 40,
  /** How many of the newest notebook words the AI is shown. */
  notebookWords: 300,
}

/** The messages a failed check answers with (400). Full sentences, shown to the user. */
export const AGENT_MESSAGES = {
  messagesRequired: 'Messages are required.',
  messagesNotList: 'Messages must be a list.',
  messagesEmpty: 'Send at least one message.',
  messagesTooMany: `A conversation can have at most ${AGENT_LIMITS.messagesMax} messages.`,
  roleUnknown: 'Each message must come from "user" or "assistant".',
  contentNotText: 'Each message must be text.',
  contentEmpty: 'A message must not be empty.',
  contentTooLong: `A message must be at most ${AGENT_LIMITS.messageMax} characters.`,
  lastNotUser: 'The last message must be from the user.',
}

/** The parts of a word the helper proof-reads. */
export const CHECKED_FIELDS = ['term', 'meaning', 'example'] as const
export type CheckedField = (typeof CHECKED_FIELDS)[number]

/** One correction the helper proposes for a word that is about to be saved. */
export interface WordIssue {
  field: CheckedField
  /** The whole field, corrected. */
  suggestion: string
  /** One short sentence saying what was changed. */
  note: string
}

/** Limits for a word Penny fills in (POST /api/agent/fill-word). */
export const FILL_LIMITS = {
  /** The most other meanings sent back. */
  alternativesMax: 3,
  /** The most characters in one other meaning: a short gloss, not a sentence. */
  alternativeMax: 80,
}

/** The messages the fill-in route answers with when it cannot help. Shown to the user. */
export const FILL_MESSAGES = {
  contextNotObject: 'Context must be an object with meaning, example or partOfSpeech.',
  /** 422: the term is not something Penny can look up. */
  notAWord:
    'That does not look like an English word or phrase, so Penny cannot fill it in. Check the spelling and try again.',
  /** 422: the AI declined to answer for this term. */
  declined: 'Penny cannot fill in that one. Try another word.',
  /** 502: the AI answered, but not with something usable. */
  badAnswer: 'Penny could not fill in this word. Try again in a moment.',
}

/** What Penny proposes for a word, ready to put in the form. */
export interface WordFill {
  /** The meaning in Vietnamese, as short as a learner's dictionary puts it. */
  meaningVi: string
  /** One natural English sentence that uses the term. */
  example: string
  /** How the term is said, in IPA between slashes, for example "/ˈæp.əl/". */
  ipa: string
  partOfSpeech: PartOfSpeech
  /** Other common meanings of the term, in Vietnamese. Left out when there are none. */
  alternatives?: string[]
  /**
   * For a phrase, its key words (see words/word-focus.ts), as the term writes them. Left out
   * for a single word, and when Penny gave none that are words of the term.
   */
  focus?: string
}
