interface GoalRingProps {
  /** Words reviewed today. */
  done: number
  /** The daily goal. */
  goal: number
  /** `md` for a panel (80 px), `sm` for one line of text (44 px). */
  size?: 'md' | 'sm'
}

const SIZES = {
  md: 'size-20 text-[0.95rem]',
  sm: 'size-11 text-[0.6rem]',
}

/** The ring's radius in the 44 × 44 drawing, and the length of its line. */
const RADIUS = 18
const LENGTH = 2 * Math.PI * RADIUS

/**
 * How far today's reviews are towards the daily goal: a ring drawn in pencil grey that fills
 * with ink as words are reviewed, and turns green once the goal is reached. "7/10" is written
 * in the middle. Purely a picture: it is hidden from screen readers, so put the same
 * numbers in words next to it.
 */
export function GoalRing({ done, goal, size = 'md' }: GoalRingProps) {
  const share = goal > 0 ? Math.min(done / goal, 1) : 0
  const reached = goal > 0 && done >= goal

  return (
    <div aria-hidden className={`relative shrink-0 ${SIZES[size]}`}>
      <svg viewBox="0 0 44 44" className="size-full -rotate-90">
        <circle cx="22" cy="22" r={RADIUS} className="fill-none stroke-ink/10" strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r={RADIUS}
          className={`fill-none transition-[stroke-dashoffset] duration-700 ease-soft ${reached ? 'stroke-leaf' : 'stroke-grape'}`}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          // An empty ring draws nothing at all, not a dot from the round line cap.
          strokeDashoffset={LENGTH * (1 - share)}
          opacity={share === 0 ? 0 : 1}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display leading-none tracking-tight">
        {reached ? (
          <svg viewBox="0 0 16 16" className="size-[38%] fill-none stroke-leaf-deep stroke-[2.25]">
            <path d="M3 8.5l3.2 3L13 4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <>
            {done}
            <span className="text-ink-soft">/{goal}</span>
          </>
        )}
      </span>
    </div>
  )
}
