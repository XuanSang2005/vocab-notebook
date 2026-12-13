import { isSameName, TOPIC_LIMITS } from '../topics/topic.rules'

/**
 * The messages of the library's routes. The frontend shows these to the user as they are, so
 * each is a full sentence.
 */
export const LIBRARY_MESSAGES = {
  /** 404 for a topic that is not shared, the same as for one that does not exist. */
  topicNotFound: 'Topic not found in the library.',
  /** 404 for a word that is not one of the shared topic's words. */
  wordNotFound: 'Word not found in this topic.',
  /** 409 for a single word whose term the reader already has. */
  alreadyHave: (term: string) => `You already have “${term}” in your notebook.`,
}

/**
 * The name for the copy of a shared topic in the reader's notebook: the shared topic's own
 * name when the reader has no topic called that (ignoring case), otherwise "Name (2)",
 * "Name (3)" and so on, the first one that is free. The name is shortened when needed so
 * that the number still fits in TOPIC_LIMITS.nameMax characters.
 */
export function copyName(name: string, takenNames: string[]): string {
  const isFree = (candidate: string) => !takenNames.some((taken) => isSameName(taken, candidate))
  if (isFree(name)) return name

  for (let number = 2; ; number++) {
    const suffix = ` (${number})`
    // Characters as PostgreSQL counts them for varchar(40): code points, not UTF-16 units.
    const room = TOPIC_LIMITS.nameMax - suffix.length
    const stem = Array.from(name).slice(0, room).join('').trimEnd()
    const candidate = `${stem}${suffix}`
    if (isFree(candidate)) return candidate
  }
}
