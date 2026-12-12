interface LogoProps {
  /** Sets the size: the mark and the name both scale with the font size (for example `text-xl`). */
  className?: string
  /** Only the square mark, for places with little room. */
  markOnly?: boolean
}

/**
 * The Vocab Notebook logo: the mark, then the name.
 * The same mark is the browser tab icon (public/favicon.svg); keep the two drawings in step.
 */
export function Logo({ className = '', markOnly = false }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-[0.5em] ${className}`}>
      <LogoMark className="size-[1.7em] shrink-0" />
      {!markOnly && (
        <span className="font-display leading-none tracking-[-0.02em] text-ink">
          <span className="font-[620]">vocab</span>
          <span className="font-[380] text-ink-soft"> notebook</span>
        </span>
      )}
    </span>
  )
}

/**
 * The mark: a notebook page (two punched holes) carrying a "v" that is also a tick, for a
 * word that has been kept, underlined with a stroke of highlighter.
 */
function LogoMark({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 40 40" className={className}>
      <rect width="40" height="40" rx="11" fill="#6d5ce8" />
      <circle cx="6" cy="14.5" r="1.6" fill="#fffbf4" fillOpacity="0.85" />
      <circle cx="6" cy="25.5" r="1.6" fill="#fffbf4" fillOpacity="0.85" />
      <rect
        x="11.5"
        y="28.4"
        width="20"
        height="5.4"
        rx="2.7"
        fill="#ffe08a"
        transform="rotate(-3 21.5 31)"
      />
      <path
        d="M14 12.5L20.4 25.4L30 9.2"
        fill="none"
        stroke="#fff"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
