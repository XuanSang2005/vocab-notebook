import { useState, type MouseEvent } from 'react'
import { useSpeech } from '../hooks/useSpeech.ts'

/** The rate of the "slow" button: clear enough to hear each sound. */
export const SLOW_RATE = 0.7

const SIZES = {
  /** In a list row, beside a term in body text. */
  sm: { button: 'size-8', icon: 'size-[1.125rem]', slow: 'h-8 px-2.5 text-xs', ring: '' },
  /** Beside a large heading; a full finger-sized target. */
  md: {
    button: 'size-11',
    icon: 'size-6',
    slow: 'h-11 px-3.5 text-sm',
    ring: 'ring-1 ring-ink/10',
  },
}

const base =
  'inline-flex shrink-0 items-center justify-center rounded-full transition-[background-color,color,box-shadow] duration-200 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape'
const idle = 'text-ink-soft hover:bg-lilac/50 hover:text-grape'
const active = 'bg-lilac text-grape ring-1 ring-grape/25'

interface SpeakButtonProps {
  /** What is read aloud, and named in the button's label. */
  text: string
  size?: keyof typeof SIZES
  /** Also show a small "slow" button that reads at {@link SLOW_RATE}. */
  withSlow?: boolean
  className?: string
}

/**
 * A speaker button that reads a word aloud with the browser's voice. Renders nothing when
 * the browser cannot speak. Safe inside a link or a clickable row: the click goes no further.
 */
export function SpeakButton({
  text,
  size = 'sm',
  withSlow = false,
  className = '',
}: SpeakButtonProps) {
  const { supported, speaking, speak } = useSpeech()
  // Which rate the last reading used, so only the button that started it lights up.
  const [rate, setRate] = useState(1)

  if (!supported) return null

  const sizes = SIZES[size]

  const say = (event: MouseEvent, nextRate: number) => {
    // Keep a surrounding link or row from acting on the click.
    event.preventDefault()
    event.stopPropagation()
    setRate(nextRate)
    speak(text, { rate: nextRate })
  }

  const speakingNormal = speaking && rate !== SLOW_RATE
  const speakingSlow = speaking && rate === SLOW_RATE

  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <button
        type="button"
        aria-label={`Pronounce “${text}”`}
        data-speaking={speakingNormal || undefined}
        onClick={(event) => say(event, 1)}
        className={`${base} ${sizes.button} ${speakingNormal ? active : `${idle} ${sizes.ring}`}`}
      >
        <SpeakerIcon className={sizes.icon} speaking={speakingNormal} />
      </button>
      {withSlow && (
        <button
          type="button"
          aria-label={`Pronounce “${text}” slowly`}
          data-speaking={speakingSlow || undefined}
          onClick={(event) => say(event, SLOW_RATE)}
          className={`${base} ${sizes.slow} font-medium ${speakingSlow ? active : `${idle} ring-1 ring-ink/10`}`}
        >
          slow
        </button>
      )}
    </span>
  )
}

/** A speaker with two sound waves; the waves pulse while the word is being read. */
function SpeakerIcon({ className, speaking }: { className: string; speaking: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`${className} fill-none stroke-current stroke-[1.75]`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" className="fill-current/15" />
      <g className={speaking ? 'animate-pulse motion-reduce:animate-none' : undefined}>
        <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
        <path d="M18.2 6.6a7.6 7.6 0 0 1 0 10.8" />
      </g>
    </svg>
  )
}
