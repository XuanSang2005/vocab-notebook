import type * as Api from '@inkling/shared'
import type { WithDates } from '@inkling/shared'
import type { Topic } from '../topics/topic.entity'

/**
 * The JSON the library's routes answer with, as the server builds it. The JSON itself is
 * described once, in @inkling/shared (shared/src/library.ts), which the frontend reads too;
 * these are the same types with a real `Date` for `publishedAt` and the `Topic` entity (sent
 * as it is) for the reader's new topic.
 */

export type { LibraryWord } from '@inkling/shared'

/** A topic as the library shows it to everyone: only what its sharer chose to make public. */
export type LibraryTopic = WithDates<Api.LibraryTopic, 'publishedAt'>

/** One entry of the library's list: the topic with a few of its newest terms as a taste. */
export type LibraryListing = WithDates<Api.LibraryListing, 'publishedAt'>

/** The answer of GET /api/library/:id: a shared topic with all its words, newest first. */
export type LibraryTopicWithWords = WithDates<Api.LibraryTopicWithWords, 'publishedAt'>

/**
 * The answer of POST /api/library/:id/copy: what copying a shared topic into the reader's
 * notebook did.
 */
export type LibraryCopyReport = Omit<Api.LibraryCopyReport, 'topic'> & {
  /** The new topic in the reader's notebook; null when the reader already had every word. */
  topic: Topic | null
}
