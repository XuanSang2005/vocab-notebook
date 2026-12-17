import type { Topic, TopicColor } from './topic.ts'

/** The library: topics their owners shared, as anyone can read them. */

/** A topic as the library shows it to everyone: what its sharer chose to make public. */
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
  /** When it was shared. ISO 8601 timestamp */
  publishedAt: string
}

/** One entry of the library's list: the topic with a few of its newest terms as a taste. */
export interface LibraryListing extends LibraryTopic {
  preview: string[]
}

/** A word of a shared topic. It can be read here, not changed, and has no `topicId`. */
export interface LibraryWord {
  id: string
  term: string
  meaning: string
  /** A sentence that uses the term, or null. */
  example: string | null
  /** Lower-case, without the leading `#`. */
  tags: string[]
}

/** The answer of GET /api/library/:id: a shared topic with all its words, newest first. */
export interface LibraryTopicWithWords extends LibraryTopic {
  words: LibraryWord[]
}

/** What "Add to my notebook" did with a shared topic (POST /api/library/:id/copy). */
export interface LibraryCopyReport {
  /**
   * The new topic in the reader's notebook, holding the copies. Null when the reader already
   * had every word: then nothing was made.
   */
  topic: Topic | null
  /** How many words were copied into the new topic. */
  added: number
  /** The terms left out because the reader already has a word with that term. */
  skipped: string[]
}
