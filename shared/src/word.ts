/**
 * Words, the entries of a notebook: their fields as the words API sends and takes them, the
 * limits the server enforces and the forms check before saving, and how terms are compared.
 */

/** The parts of speech a word can be marked with. The column is varchar(20). */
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

/** True when `value` is one of PARTS_OF_SPEECH. */
export function isPartOfSpeech(value: unknown): value is PartOfSpeech {
  return typeof value === 'string' && (PARTS_OF_SPEECH as readonly string[]).includes(value)
}

/**
 * Limits for a word. The server refuses anything past them and the forms check the same ones,
 * so errors show before saving. The column sizes in the backend's word.entity.ts match.
 */
export const WORD_LIMITS = {
  termMax: 80,
  meaningMax: 500,
  exampleMax: 500,
  tagsMax: 8,
  tagMax: 24,
  /** A tag is lower-case letters and digits, with single hyphens between them. */
  tagPattern: /^[a-z0-9]+(-[a-z0-9]+)*$/,
  /** How the term is said, in IPA, for example "/ˈæp.əl/". */
  ipaMax: 80,
  /** The user's own notes on the word; may run over several lines. */
  notesMax: 1000,
  /** The key words of the term (see focus.ts): never longer than the term. */
  focusMax: 80,
  /** The most words one import (POST /api/words/import) may hold. */
  importMax: 500,
}

/**
 * A term as it is compared to find a word the user already has: no difference of case, of
 * spacing, or of how accents are stored. The app's "You already have" warning, an import and
 * a copy from the library all compare this way. `toLowerCase` rather than
 * `toLocaleLowerCase`, so a browser set to Turkish compares "I" the way the server does.
 */
export function normaliseTerm(term: string): string {
  return term.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** One vocabulary entry the user has noted, as GET /api/words sends it. */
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

/** What is sent to import many words at once: they all go in one topic (null: none). */
export interface WordImport {
  topicId: string | null
  /** At most WORD_LIMITS.importMax. Each is checked like a new word; `topicId` is given once. */
  words: Array<Omit<WordInput, 'topicId'>>
}

/** One word of an import that was not added, and why (one of the server's skip reasons). */
export interface SkippedWord {
  term: string
  reason: string
}

/** The answer of POST /api/words/import. */
export interface ImportResult {
  /** How many words were added. */
  created: number
  /** The words that were left out (already there, or twice in the import), in the order sent. */
  skipped: SkippedWord[]
}
