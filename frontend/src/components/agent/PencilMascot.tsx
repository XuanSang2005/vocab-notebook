import { useRef } from 'react'
import { useEyesFollowPointer } from '../../hooks/useEyesFollowPointer.ts'

/**
 * How the pencil feels:
 * - `idle`: watching the pointer.
 * - `thinking`: waiting for an answer; it looks up and wiggles.
 * - `happy`: an answer has just arrived; it hops.
 * - `sad`: something went wrong; it shakes its head.
 */
export type PencilMood = 'idle' | 'thinking' | 'happy' | 'sad'

const INK = '#322c52'

/** While thinking the eyes look up and a little to the side, away from the pointer. */
const LOOKING_UP = { x: 0.35, y: -1 }

interface PencilMascotProps {
  mood: PencilMood
  /** Size, as classes on the drawing. */
  className?: string
}

/**
 * Penny, the pencil from the sign-in page, standing on her eraser. She is the face of the
 * in-app helper. Decoration only: the button around her carries the accessible name.
 */
export function PencilMascot({ mood, className = '' }: PencilMascotProps) {
  const drawing = useRef<SVGSVGElement>(null)
  useEyesFollowPointer(drawing, mood === 'thinking' ? LOOKING_UP : null)

  // The hop and the shake play once each time the mood turns happy or sad.
  const reaction = mood === 'happy' ? 'animate-hop' : mood === 'sad' ? 'animate-shake' : ''

  return (
    <svg ref={drawing} aria-hidden viewBox="0 0 80 204" className={`overflow-visible ${className}`}>
      <g key={mood} className={`origin-bottom [transform-box:fill-box] ${reaction}`}>
        <g
          className={`origin-bottom animate-sway [transform-box:fill-box] ${mood === 'thinking' ? '[animation-duration:0.9s]' : ''}`}
        >
          {/* Tip and lead */}
          <polygon points="12,66 68,66 40,8" fill="#ffd9c0" />
          <polygon points="31,27 49,27 40,8" fill="#6d5ce8" />
          {/* Body */}
          <rect x="12" y="66" width="56" height="100" fill="#ffdf80" />
          <rect x="31" y="66" width="18" height="100" fill="#ffeaa8" />
          {/* Band and eraser */}
          <rect x="12" y="166" width="56" height="14" fill="#cdc6ea" />
          <path d="M12 180H68V194Q68 202 60 202H20Q12 202 12 194Z" fill="#ffb3cb" />

          {/* Face */}
          <circle cx="20" cy="124" r="5" fill="#ffb3cb" fillOpacity="0.75" />
          <circle cx="60" cy="124" r="5" fill="#ffb3cb" fillOpacity="0.75" />
          {[28, 52].map((x) => (
            <g key={x} transform={`translate(${x} 108)`}>
              <g className="origin-center animate-blink [transform-box:fill-box]">
                <circle r="9" fill="#fff" />
                <circle
                  data-pupil
                  data-reach="4"
                  r="4.2"
                  fill={INK}
                  className="transition-[translate] duration-150 ease-out"
                />
              </g>
            </g>
          ))}
          {mood === 'happy' && <path d="M32 126Q40 138 48 126Z" fill={INK} />}
          {mood === 'sad' && (
            <path
              d="M33 133Q40 126 47 133"
              fill="none"
              stroke={INK}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          )}
          {mood === 'thinking' && <circle cx="40" cy="130" r="3.4" fill={INK} />}
          {mood === 'idle' && (
            <path
              d="M33 127Q40 134 47 127"
              fill="none"
              stroke={INK}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          )}
        </g>
      </g>
    </svg>
  )
}
