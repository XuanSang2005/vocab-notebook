/** Topics, groups of words that belong together: their fields, colours and limits. */

/** The colours a topic can have, in the order new topics are given them. */
export const TOPIC_COLORS = ['peach', 'butter', 'mint', 'sky', 'lilac', 'rose'] as const

export type TopicColor = (typeof TOPIC_COLORS)[number]

/**
 * Limits for a topic. The server refuses anything past them and the forms check the same ones.
 * The column sizes in the backend's topic.entity.ts match.
 */
export const TOPIC_LIMITS = {
  nameMax: 40,
  /** What the topic is about, written when it is shared in the library. */
  descriptionMax: 200,
  /** The name shown as "Shared by …" in the library. */
  sharedByMax: 40,
}

/** True when two topic names are the same apart from capitals: "Travel" and "TRAVEL". */
export function isSameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}

/** A group of words that belong together, for example "Travel". A word has at most one. */
export interface Topic {
  id: string
  name: string
  color: TopicColor
  /** What the topic is about, written for the library. Null when nothing was written. */
  description: string | null
  /** The name shown as "Shared by …" in the library, or null. */
  sharedBy: string | null
  /** When the topic was shared in the library (ISO 8601), or null while it is private. */
  publishedAt: string | null
  /** How many words are in the topic right now. */
  wordCount: number
  /** ISO 8601 timestamp */
  createdAt: string
}

/** What the user fills in to create or change a topic. */
export interface TopicInput {
  name: string
  color: TopicColor
}

/** What the user fills in to share a topic in the library. Null means "none". */
export interface TopicSharing {
  description: string | null
  sharedBy: string | null
}
