import {
  MASTERY_LABELS,
  MASTERY_LEVELS,
  type MasteryLevel,
  type MasteryMap,
  type WordMastery,
} from '../../types/mastery.ts'
import { timeUntil } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'

/** The words at each level, as a sentence names them: "No mastered words here." */
export const MASTERY_PHRASES: Record<MasteryLevel, string> = {
  new: 'new words',
  learning: 'words you are learning',
  familiar: 'familiar words',
  mastered: 'mastered words',
}

/** A word the server has not described yet: never reviewed. */
const NEVER_REVIEWED: WordMastery = { level: 'new', due: null, lapses: 0 }

/**
 * How well the word `wordId` is known. A word missing from the map (for example one added
 * after the map was loaded) was never reviewed, so it is new.
 */
export function masteryOf(map: MasteryMap, wordId: string): WordMastery {
  return map[wordId] ?? NEVER_REVIEWED
}

/** How many of `words` are at each level. */
export function countMastery(words: Word[], map: MasteryMap): Record<MasteryLevel, number> {
  const counts = Object.fromEntries(MASTERY_LEVELS.map((level) => [level, 0])) as Record<
    MasteryLevel,
    number
  >
  for (const word of words) counts[masteryOf(map, word.id).level] += 1
  return counts
}

/** How many dots of three a level fills: none for a new word, three for a mastered one. */
export function masteryDots(level: MasteryLevel): number {
  return MASTERY_LEVELS.indexOf(level)
}

/**
 * One line about a word's mastery, for a tooltip and screen readers:
 * "Familiar — due in 4 days", "Learning — due now, forgotten once", "New — not reviewed yet".
 */
export function describeMastery(mastery: WordMastery, now: number = Date.now()): string {
  const label = MASTERY_LABELS[mastery.level]
  if (mastery.due === null) return `${label} — not reviewed yet`

  const until = timeUntil(mastery.due, now)
  const due = until === 'now' ? 'due now' : `due ${until}`
  if (mastery.lapses === 0) return `${label} — ${due}`
  const times = mastery.lapses === 1 ? 'once' : `${mastery.lapses} times`
  return `${label} — ${due}, forgotten ${times}`
}
