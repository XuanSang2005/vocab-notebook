/**
 * Limits for a word. The column sizes in word.entity.ts and the frontend's WORD_LIMITS
 * (frontend/src/types/word.ts) use the same numbers.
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
  /** The key words of the term (see word-focus.ts): never longer than the term. */
  focusMax: 80,
  /** The most words one import (POST /api/words/import) may hold. */
  importMax: 500,
}

/**
 * The parts of speech a word can be marked with. The frontend's PARTS_OF_SPEECH
 * (frontend/src/types/word.ts) is the same list; the column is varchar(20).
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

/** True when `value` is one of PARTS_OF_SPEECH. */
export function isPartOfSpeech(value: unknown): value is PartOfSpeech {
  return typeof value === 'string' && (PARTS_OF_SPEECH as readonly string[]).includes(value)
}

/**
 * Cleans up a part of speech as it was sent: "  Noun " becomes "noun", and empty text becomes
 * null ("not set"). Anything that is not a string is returned untouched, so the rules can reject it.
 */
export function normalisePartOfSpeech(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const cleaned = value.trim().toLowerCase()
  return cleaned === '' ? null : cleaned
}

/** Cleans up one tag as the user typed it: "  #Phrasal-Verb " becomes "phrasal-verb". */
function normaliseTag(tag: string): string {
  const trimmed = tag.trim()
  const withoutHash = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed
  return withoutHash.toLowerCase()
}

/**
 * Cleans up every tag in a list and removes duplicates, keeping the first of each.
 * Anything that is not a list, and any item that is not a string, is returned untouched,
 * so the validation rules can reject it.
 */
export function normaliseTags(value: unknown): unknown {
  if (!Array.isArray(value)) return value
  const tags = value.map((tag: unknown) => (typeof tag === 'string' ? normaliseTag(tag) : tag))
  // A Set keeps only the first of each value, in the order they were added.
  return [...new Set(tags)]
}

/**
 * A term as it is compared to find a word the user already has: no difference of case, of
 * spacing, or of how accents are stored. The frontend's `normaliseTerm`
 * (frontend/src/components/word-form/duplicates.ts) compares the same way.
 */
export function normaliseTerm(term: string): string {
  return term.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * The message sent back (with status 400) for each rule that can fail.
 * The frontend shows these to the user as they are, so each is a full sentence.
 */
export const WORD_MESSAGES = {
  termRequired: 'Term is required.',
  termNotText: 'Term must be text.',
  termEmpty: 'Term must not be empty.',
  termTooLong: `Term must be at most ${WORD_LIMITS.termMax} characters.`,

  meaningRequired: 'Meaning is required.',
  meaningNotText: 'Meaning must be text.',
  meaningEmpty: 'Meaning must not be empty.',
  meaningTooLong: `Meaning must be at most ${WORD_LIMITS.meaningMax} characters.`,

  exampleNotText: 'Example must be text.',
  exampleTooLong: `Example must be at most ${WORD_LIMITS.exampleMax} characters.`,

  ipaNotText: 'IPA must be text.',
  ipaTooLong: `IPA must be at most ${WORD_LIMITS.ipaMax} characters.`,

  notesNotText: 'Notes must be text.',
  notesTooLong: `Notes must be at most ${WORD_LIMITS.notesMax} characters.`,

  focusNotText: 'Key words must be text.',
  focusTooLong: `Key words must be at most ${WORD_LIMITS.focusMax} characters.`,
  focusNotInTerm:
    'Key words must be one to three words of the term, side by side (for example "meet" in "meet hygiene standards").',

  partOfSpeechUnknown: `Part of speech must be one of: ${PARTS_OF_SPEECH.join(', ')}.`,

  tagsNotList: 'Tags must be a list.',
  tagsTooMany: `A word can have at most ${WORD_LIMITS.tagsMax} tags.`,
  tagNotText: 'Each tag must be text.',
  tagBadShape:
    'Each tag can only use letters and digits, with single hyphens between them (for example: phrasal-verb).',
  tagTooLong: `Each tag must be at most ${WORD_LIMITS.tagMax} characters.`,

  importNotList: 'Words must be a list.',
  importEmpty: 'There are no words to import.',
  importTooMany: `An import can hold at most ${WORD_LIMITS.importMax} words.`,

  /** For a topicId that is not a uuid at all, and for one that no topic has. */
  topicNotFound: 'That topic does not exist.',
}

/**
 * Why a word of an import was not added (see WordsService.importWords). The frontend shows
 * these as they are.
 */
export const IMPORT_SKIP_REASONS = {
  alreadyInTopic: 'Already in this topic.',
  alreadyUnsorted: 'Already among your words without a topic.',
  repeated: 'Appears more than once in the import.',
}

/**
 * A term as it is compared to find a word the user already has: no difference of case, of
 * spacing, or of how accents are stored. The frontend's normaliseTerm
 * (frontend/src/components/word-form/duplicates.ts) does the same.
 */
export function comparableTerm(term: string): string {
  return term.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}
