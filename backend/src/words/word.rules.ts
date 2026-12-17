import { PARTS_OF_SPEECH, WORD_LIMITS } from '@inkling/shared'

/**
 * The rules of a word that only the server applies. The limits, the parts of speech and how
 * terms are compared are shared with the frontend (@inkling/shared, shared/src/word.ts).
 */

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
