import { useEffect, useRef } from 'react'

const INK = '#322c52'

/** How far away (in pixels) the pointer must be before an eye turns fully towards it. */
const FULL_TURN_DISTANCE = 220

interface PeekingMascotProps {
  /** A wide grin instead of the small smile. */
  happy?: boolean
  /** Size and position. The drawing's flat bottom edge is meant to sit on top of a card. */
  className?: string
}

/**
 * The ink blob from the sign-in page, peeking over the edge of whatever it is placed on.
 * Its eyes follow the pointer. Decoration only, so it is hidden from screen readers.
 */
export function PeekingMascot({ happy = false, className = '' }: PeekingMascotProps) {
  const drawing = useRef<SVGSVGElement>(null)

  // Turn the pupils towards the pointer. Done by hand on the elements, not through React
  // state, because it runs on every pointer move.
  useEffect(() => {
    const svg = drawing.current
    if (!svg) return

    let frame = 0
    let pointer = { x: 0, y: 0 }
    const aim = () => {
      frame = 0
      for (const pupil of svg.querySelectorAll<SVGCircleElement>('[data-pupil]')) {
        const eyeball = pupil.previousElementSibling
        if (!eyeball) continue
        const box = eyeball.getBoundingClientRect()
        const dx = pointer.x - (box.left + box.width / 2)
        const dy = pointer.y - (box.top + box.height / 2)
        const distance = Math.hypot(dx, dy) || 1
        const reach = 4.4 * Math.min(1, distance / FULL_TURN_DISTANCE)
        pupil.style.translate = `${((dx / distance) * reach).toFixed(2)}px ${((dy / distance) * reach).toFixed(2)}px`
      }
    }
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      pointer = { x: event.clientX, y: event.clientY }
      if (!frame) frame = requestAnimationFrame(aim)
    }

    window.addEventListener('pointermove', follow, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', follow)
    }
  }, [])

  return (
    <svg ref={drawing} aria-hidden viewBox="0 0 120 68" className={className}>
      <path d="M3 68C3 31 27 5 60 5C93 5 117 31 117 68Z" fill="#a99cf5" />
      <path
        d="M24 34C29 23 38 16 48 14"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.45"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="25" cy="54" r="6" fill="#ffd6e4" fillOpacity="0.7" />
      <circle cx="95" cy="54" r="6" fill="#ffd6e4" fillOpacity="0.7" />
      {[43, 77].map((x) => (
        <g key={x} transform={`translate(${x} 41)`}>
          <g className="origin-center animate-blink [transform-box:fill-box]">
            <circle r="10" fill="#fff" />
            <circle
              data-pupil
              r="4.6"
              fill={INK}
              className="transition-[translate] duration-150 ease-out"
            />
          </g>
        </g>
      ))}
      {happy ? (
        <path d="M51 56Q60 68 69 56Z" fill={INK} />
      ) : (
        <path
          d="M52 57Q60 64 68 57"
          fill="none"
          stroke={INK}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  )
}
