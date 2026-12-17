import type { TopicColor } from '@inkling/shared'

/**
 * Topics as the API sends and takes them, their colours and limits. Shared with the server in
 * @inkling/shared (shared/src/topic.ts); this file keeps the old import path and adds what only
 * the app needs: the colour classes.
 */
export {
  isSameName,
  type Topic,
  TOPIC_COLORS,
  TOPIC_LIMITS,
  type TopicColor,
  type TopicInput,
  type TopicSharing,
} from '@inkling/shared'

/** The background class for each topic colour. Written out so Tailwind can find the classes. */
export const TOPIC_TONES: Record<TopicColor, string> = {
  peach: 'bg-peach',
  butter: 'bg-butter',
  mint: 'bg-mint',
  sky: 'bg-sky',
  lilac: 'bg-lilac',
  rose: 'bg-rose',
}
