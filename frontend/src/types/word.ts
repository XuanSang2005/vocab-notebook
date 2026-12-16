/**
 * The parts of speech a word can be marked with. The backend's PARTS_OF_SPEECH
 * (backend/src/words/word.rules.ts) is the same list.
 */
export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'phrase',
  'idiom',
  'phrasal-verb',
  'other',
] as const
export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number]

/** One vocabulary entry the user has noted. */
export interface Word {
  id: string
  term: string
  meaning: string
  /** A sentence that uses the term. Null when the user has not written one. */
  example: string | null
  /**
   * How the term is said, in IPA (for example "/ˈæp.əl/"). Null when not given.
   * The API always sends `ipa` and `partOfSpeech`; they are optional here only so that test
   * fixtures written before them still type-check. Treat undefined like null.
   */
  ipa?: string | null
  /** Null when not given. */
  partOfSpeech?: PartOfSpeech | null
  /**
   * The user's own notes (a mnemonic, collocations, where they met the word), possibly over
   * several lines. Null when not given. Optional for the same reason as `ipa`.
   */
  notes?: string | null
  /**
   * The key words of the term (see focus.ts): the one to three words, side by side, that
   * review gaps ask for ("meet" in "meet hygiene standards"). Null until the learner or Penny
   * gives them. Optional for the same reason as `ipa`.
   */
  focus?: string | null
  /** Lower-case, without the leading `#`. */
  tags: string[]
  /** The topic this word belongs to, or null when it has not been put in one. */
  topicId: string | null
  /** ISO 8601 timestamp */
  createdAt: string
}

/** What the user fills in to create or change a word. */
export interface WordInput {
  term: string
  meaning: string
  example: string | null
  /**
   * Left out: unchanged (or none, for a new word). Null or empty: none. Optional so that code
   * that does not know these fields yet keeps working.
   */
  ipa?: string | null
  partOfSpeech?: PartOfSpeech | null
  /** Same as `ipa`: left out keeps what the word has; null or empty removes the notes. */
  notes?: string | null
  /** Same as `ipa`: left out keeps what the word has; null or empty removes the key words. */
  focus?: string | null
  tags: string[]
  topicId: string | null
}

/** Limits the backend enforces. Forms check the same ones so errors show before saving. */
export const WORD_LIMITS = {
  termMax: 80,
  meaningMax: 500,
  exampleMax: 500,
  tagsMax: 8,
  tagMax: 24,
  ipaMax: 80,
  notesMax: 1000,
  focusMax: 80,
  /** A tag is lower-case letters and digits, with single hyphens between them. */
  tagPattern: /^[a-z0-9]+(-[a-z0-9]+)*$/,
}

/** What is sent to import many words at once: they all go in one topic (null: none). */
export interface WordImport {
  topicId: string | null
  /** At most 500. Each is checked like a new word; `topicId` is given once, above. */
  words: Array<Omit<WordInput, 'topicId'>>
}

/** What the API answers to an import. */
export interface ImportResult {
  /** How many words were added. */
  created: number
  /** The words that were left out (already there, or twice in the import), and why. */
  skipped: Array<{ term: string; reason: string }>
}
