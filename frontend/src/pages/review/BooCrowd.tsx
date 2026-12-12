import type { ReactNode } from 'react'

const INK = '#322c52'

/**
 * The crowd that turns up after a wrong answer: five stationery mascots (a notebook page, a
 * sticky note, an eraser, a ruler and a highlighter) come up from the bottom edge of the
 * window, scowling, under a big "BOOOO!", jeer for a couple of seconds and sink back down.
 *
 * It stands in the bottom-right corner of the window, whatever the page is scrolled to (the
 * helper has the bottom-left one), and clicks pass through it. With reduced motion it does
 * not move: it simply stays until the next question. Decoration only: the card itself says
 * the answer was wrong, so this is hidden from screen readers.
 */
export function BooCrowd() {
  return (
    <div
      aria-hidden
      data-testid="boo-crowd"
      className="pointer-events-none fixed right-3 bottom-0 z-30 flex flex-col items-end motion-safe:animate-visit sm:right-8"
    >
      <p className="mr-2 mb-1 origin-bottom-right -rotate-6 font-display text-5xl leading-none font-black tracking-tight text-coral-deep [text-shadow:0_3px_0_var(--color-paper),0_0_18px_var(--color-paper)] motion-safe:animate-pop sm:text-7xl">
        BOOOO!
      </p>

      <div className="flex items-end gap-1.5 sm:gap-2">
        <Booer order={0} className="w-14 sm:w-20">
          {/* Notebook page */}
          <svg viewBox="0 0 100 90">
            <rect
              x="12"
              y="6"
              width="76"
              height="100"
              rx="12"
              fill="#fff"
              stroke={INK}
              strokeOpacity="0.12"
            />
            <line x1="31" y1="6" x2="31" y2="90" stroke="#ee86ad" strokeOpacity="0.55" />
            <circle cx="21.5" cy="30" r="3.5" fill="#e3dafc" />
            <circle cx="21.5" cy="62" r="3.5" fill="#e3dafc" />
            <Face x={59} y={40} outlined />
          </svg>
        </Booer>

        <Booer order={1} className="w-12 sm:w-[4.5rem]">
          {/* Sticky note, one corner folded */}
          <svg viewBox="0 0 100 78">
            <path d="M10 8H72L92 28V90H10Z" fill="#ffc2a3" />
            <path d="M72 8V28H92Z" fill="#ffe4d4" />
            <Face x={50} y={46} />
          </svg>
        </Booer>

        <Booer order={2} className="w-12 sm:w-[4.5rem]">
          {/* Eraser in its paper sleeve */}
          <svg viewBox="0 0 100 72">
            <rect x="12" y="8" width="76" height="90" rx="16" fill="#ffb3cb" />
            <rect x="12" y="52" width="76" height="40" fill="#9cc4f2" />
            <rect x="12" y="58" width="76" height="5" fill="#fff" fillOpacity="0.7" />
            <Face x={50} y={30} />
          </svg>
        </Booer>

        <Booer order={3} className="w-8 sm:w-12">
          {/* Ruler */}
          <svg viewBox="0 0 60 112">
            <rect x="8" y="6" width="44" height="120" rx="8" fill="#ffdf80" />
            {[22, 34, 46, 58, 70, 82, 94, 106].map((y, index) => (
              <line
                key={y}
                x1="8"
                y1={y}
                x2={index % 2 === 0 ? 20 : 15}
                y2={y}
                stroke={INK}
                strokeOpacity="0.45"
                strokeWidth="2"
              />
            ))}
            <Face x={34} y={44} size={0.8} />
          </svg>
        </Booer>

        <Booer order={4} className="w-9 sm:w-14">
          {/* Highlighter, tip up */}
          <svg viewBox="0 0 70 100">
            <path d="M25 6H45L50 24H20Z" fill="#56b98b" />
            <rect x="13" y="24" width="44" height="90" rx="9" fill="#cdf3de" />
            <rect x="13" y="78" width="44" height="7" fill="#56b98b" fillOpacity="0.55" />
            <Face x={35} y={50} size={0.85} />
          </svg>
        </Booer>
      </div>
    </div>
  )
}

interface BooerProps {
  children: ReactNode
  /** Place in the row, used to put each one's rocking out of step. */
  order: number
  /** Width. The drawing's height follows its own shape. */
  className: string
}

/** One member of the crowd, rocking on its flat bottom edge, out of step with its neighbours. */
function Booer({ children, order, className }: BooerProps) {
  return (
    <div
      className={`shrink-0 origin-bottom [animation-duration:0.9s] [animation-iteration-count:infinite] motion-safe:animate-shake ${className}`}
      style={{ animationDelay: `${order * -210}ms` }}
    >
      {children}
    </div>
  )
}

interface FaceProps {
  /** The point between the eyes, in the drawing's own units. */
  x: number
  y: number
  /** Scale, for the narrow mascots. */
  size?: number
  /** Draw a line around the eyeballs; needed on a white mascot. */
  outlined?: boolean
}

/** A booing face: eyes looking down at the card, slanted brows, and a mouth open in an "o". */
function Face({ x, y, size = 1, outlined = false }: FaceProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {[-11, 11].map((eye) => (
        <g key={eye}>
          <circle
            cx={eye}
            r="8"
            fill="#fff"
            stroke={INK}
            strokeWidth={outlined ? 1.6 : 0}
            strokeOpacity="0.85"
          />
          <circle cx={eye + 1.5} cy="3" r="3.7" fill={INK} />
          {/* The brow: high at the outer end, low towards the nose. */}
          <line
            x1={eye * 1.75}
            y1="-13.5"
            x2={eye * 0.4}
            y2="-8.5"
            stroke={INK}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      ))}
      <ellipse cy="18" rx="6" ry="7.5" fill={INK} />
    </g>
  )
}
