import type { Topic } from '../topics/topic.entity'
import type { TopicColor } from '../topics/topic.rules'

/**
 * A topic as the library shows it to everyone: only what its sharer chose to make public.
 * These are the JSON field names of GET /api/library.
 */
export interface LibraryTopic {
  /** The topic's own id. */
  id: string
  name: string
  color: TopicColor
  /** What the topic is about, or null when the sharer wrote nothing. */
  description: string | null
  /** The name the sharer gave, or null. */
  sharedBy: string | null
  /** How many words the topic holds right now. */
  wordCount: number
  /** When it was put in the library. Sent to the client as an ISO 8601 string. */
  publishedAt: Date
}

/** One entry of the library's list: the topic with a few of its newest terms as a taste. */
export interface LibraryListing extends LibraryTopic {
  preview: string[]
}

/** A word of a shared topic. No `topicId`: the reader already knows which topic it is in. */
export interface LibraryWord {
  id: string
  term: string
  meaning: string
  example: string | null
  tags: string[]
}

/** The answer of GET /api/library/:id: a shared topic with all its words, newest first. */
export interface LibraryTopicWithWords extends LibraryTopic {
  words: LibraryWord[]
}

/**
 * The answer of POST /api/library/:id/copy: what copying a shared topic into the reader's
 * notebook did.
 */
export interface LibraryCopyReport {
  /**
   * The new topic in the reader's notebook, holding the copies. Null when the reader already
   * had every word of the shared topic: then nothing was made at all.
   */
  topic: Topic | null
  /** How many words were copied into the new topic. */
  added: number
  /** The terms that were left out because the reader already has a word with that term. */
  skipped: string[]
}
