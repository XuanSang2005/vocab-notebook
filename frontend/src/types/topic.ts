/** The pastel colours a topic can have. Each name is also a theme colour (`bg-peach` and so on). */
export const TOPIC_COLORS = ['peach', 'butter', 'mint', 'sky', 'lilac', 'rose'] as const

export type TopicColor = (typeof TOPIC_COLORS)[number]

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

/** Limits the backend enforces. */
export const TOPIC_LIMITS = {
  nameMax: 40,
  descriptionMax: 200,
  sharedByMax: 40,
}

/** The background class for each topic colour. Written out so Tailwind can find the classes. */
export const TOPIC_TONES: Record<TopicColor, string> = {
  peach: 'bg-peach',
  butter: 'bg-butter',
  mint: 'bg-mint',
  sky: 'bg-sky',
  lilac: 'bg-lilac',
  rose: 'bg-rose',
}
