import { TOPIC_COLORS, TOPIC_LIMITS } from '@inkling/shared'

/**
 * The rules of a topic that only the server applies. The colours, the limits and `isSameName`
 * are shared with the frontend (@inkling/shared, shared/src/topic.ts).
 */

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
