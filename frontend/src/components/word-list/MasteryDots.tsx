import type { MasteryLevel, WordMastery } from '../../types/mastery.ts'
import { describeMastery, masteryDots } from './mastery.ts'

/** Three small dots, `level` filling none (new) to all three (mastered). Decoration only. */
export function DotsGlyph({ level }: { level: MasteryLevel }) {
  const filled = masteryDots(level)
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center gap-[3px]">
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className={`size-1.5 rounded-full ${dot < filled ? 'bg-grape/75' : 'bg-ink/15'}`}
        />
      ))}
    </span>
  )
}

interface MasteryDotsProps {
  mastery: WordMastery
  /** Position and layering, as classes. */
  className?: string
}

/**
 * How well a word is known, as 0 to 3 filled dots. Screen readers and the tooltip get it in
 * words: "Familiar — due in 4 days".
 */
export function MasteryDots({ mastery, className = '' }: MasteryDotsProps) {
  const text = describeMastery(mastery)
  return (
    <span
      role="img"
      aria-label={text}
      title={text}
      className={`inline-flex shrink-0 items-center px-1 py-2 ${className}`}
    >
      <DotsGlyph level={mastery.level} />
    </span>
  )
}
