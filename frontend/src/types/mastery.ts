import type { MasteryLevel } from '@inkling/shared'

/**
 * How well a word is known, in four steps, from least to best known (`new`, `learning`,
 * `familiar`, `mastered`). The server works out each word's level from its review card; the
 * levels, their rules and the API's types are shared with it in @inkling/shared
 * (shared/src/mastery.ts). This file keeps the old import path and adds the names on screen.
 */
export {
  MASTERY_LEVELS,
  type MasteryLevel,
  type MasteryMap,
  type WordMastery,
} from '@inkling/shared'

/** How each level is named on screen. */
export const MASTERY_LABELS: Record<MasteryLevel, string> = {
  new: 'New',
  learning: 'Learning',
  familiar: 'Familiar',
  mastered: 'Mastered',
}
