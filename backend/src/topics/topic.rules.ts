/**
 * The colours a topic can have, in the order new topics are given them.
 * The frontend's TOPIC_COLORS (frontend/src/types/topic.ts) lists the same names.
 */
export const TOPIC_COLORS = ['peach', 'butter', 'mint', 'sky', 'lilac', 'rose'] as const

export type TopicColor = (typeof TOPIC_COLORS)[number]

/**
 * Limits for a topic. The column size in topic.entity.ts and the frontend's TOPIC_LIMITS
 * (frontend/src/types/topic.ts) use the same number.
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

/** For sorting names from A to Z without looking at capitals: "apple", "Banana", "cherry". */
export function compareNames(a: string, b: string): number {
  return a.toLowerCase().localeCompare(b.toLowerCase())
}

/**
 * The message sent back for each rule that can fail (status 400, or 409 for `nameTaken`).
 * The frontend shows these to the user as they are, so each is a full sentence.
 */
export const TOPIC_MESSAGES = {
  nameRequired: 'Name is required.',
  nameNotText: 'Name must be text.',
  nameEmpty: 'Name must not be empty.',
  nameTooLong: `Name must be at most ${TOPIC_LIMITS.nameMax} characters.`,
  /** `existingName` is the name as the other topic spells it. */
  nameTaken: (existingName: string) => `You already have a topic called “${existingName}”.`,

  colorUnknown: `Colour must be one of: ${TOPIC_COLORS.join(', ')}.`,

  descriptionNotText: 'Description must be text.',
  descriptionTooLong: `Description must be at most ${TOPIC_LIMITS.descriptionMax} characters.`,
  sharedByNotText: 'Your name must be text.',
  sharedByTooLong: `Your name must be at most ${TOPIC_LIMITS.sharedByMax} characters.`,
  publishEmpty: 'Add a word to this topic before sharing it.',
}
