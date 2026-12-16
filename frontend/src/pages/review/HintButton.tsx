import { quietButton } from '../../components/styles.ts'

interface HintButtonProps {
  onHint: () => void
  /** True when there is nothing more to show. */
  disabled: boolean
  /** What a screen reader hears: starts with the visible "Hint", then says what it does. */
  label?: string
}

/**
 * The button that shows a little more of a typed answer at each press (see hints.ts). Using
 * it caps the answer at Hard in spaced repetition, so it is a quiet button, never the main one.
 */
export function HintButton({
  onHint,
  disabled,
  label = 'Hint: show more of the answer',
}: HintButtonProps) {
  return (
    <button
      type="button"
      onClick={onHint}
      disabled={disabled}
      aria-label={label}
      className={`${quietButton} min-h-11`}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-4 fill-none stroke-current stroke-2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
      </svg>
      Hint
    </button>
  )
}
