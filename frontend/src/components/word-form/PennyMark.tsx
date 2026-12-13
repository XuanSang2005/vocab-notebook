/**
 * The light wash on a field Penny filled in, kept until the learner changes it. `!` because
 * the field's own look sets a transparent background.
 */
export const pennyTint = 'bg-lilac/30! rounded-t-md'

/**
 * The small note under a field Penny filled in: the learner should read it before saving.
 * Its id is in the field's `aria-describedby`, so screen readers say it with the field.
 */
export function PennyMark({ id }: { id: string }) {
  return (
    <p id={id} className="inline-flex items-center gap-1 text-grape">
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="size-3.5 fill-none stroke-current stroke-[1.6]"
      >
        <path d="M10.5 2.5l3 3-7.5 7.5H3v-3z" strokeLinejoin="round" />
      </svg>
      Filled in by Penny, check it
    </p>
  )
}

interface PennyOfferProps {
  /** What Penny would write in the field. */
  suggestion: string
  /** The field's name in lower case, for the button's label, such as "meaning". */
  field: string
  onUse: () => void
}

/**
 * Penny's proposal for a field the learner has already filled in: shown under it, and only
 * taken when the learner presses "Use". What they typed is never replaced on its own.
 */
export function PennyOffer({ suggestion, field, onUse }: PennyOfferProps) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-ink-soft">
      <span className="min-w-0 wrap-anywhere">
        Penny suggests: <span className="font-medium text-ink">{suggestion}</span>
      </span>
      <button
        type="button"
        onClick={onUse}
        aria-label={`Use Penny’s ${field}: ${suggestion}`}
        className="rounded-full px-2 py-0.5 font-medium text-grape ring-1 ring-grape/30 transition-colors duration-200 hover:bg-lilac/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
      >
        Use
      </button>
    </p>
  )
}
