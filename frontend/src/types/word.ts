/** One vocabulary entry the user has noted. */
export interface Word {
  id: string
  term: string
  meaning: string
  /** A sentence that uses the term. Null when the user has not written one. */
  example: string | null
  /** Lower-case, without the leading `#`. */
  tags: string[]
  /** ISO 8601 timestamp */
  createdAt: string
}

/** What the user fills in to create or change a word. */
export interface WordInput {
  term: string
  meaning: string
  example: string | null
  tags: string[]
}

/** Limits the backend enforces. Forms check the same ones so errors show before saving. */
export const WORD_LIMITS = {
  termMax: 80,
  meaningMax: 500,
  exampleMax: 500,
  tagsMax: 8,
  tagMax: 24,
  /** A tag is lower-case letters and digits, with single hyphens between them. */
  tagPattern: /^[a-z0-9]+(-[a-z0-9]+)*$/,
}
