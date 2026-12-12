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
}

/**
 * Removes the spaces around a piece of text.
 * Anything that is not a string is returned untouched, so the validation rules can reject it.
 */
export function trimText(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value
}

/** Like `trimText`, but text that is empty after trimming becomes null ("no example"). */
export function trimTextOrNull(value: unknown): unknown {
  const trimmed = trimText(value)
  return trimmed === '' ? null : trimmed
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
 * For @ValidateIf: true when the field was sent at all (a field left out of the body is
 * undefined). Unlike @IsOptional, this still checks a field that was sent as null.
 */
export function wasSent(_body: unknown, value: unknown): boolean {
  return value !== undefined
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

  tagsNotList: 'Tags must be a list.',
  tagsTooMany: `A word can have at most ${WORD_LIMITS.tagsMax} tags.`,
  tagNotText: 'Each tag must be text.',
  tagBadShape:
    'Each tag can only use letters and digits, with single hyphens between them (for example: phrasal-verb).',
  tagTooLong: `Each tag must be at most ${WORD_LIMITS.tagMax} characters.`,
}
