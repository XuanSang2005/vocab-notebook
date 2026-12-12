interface FieldLabelProps {
  /** The id of the input this label names. */
  htmlFor: string
  children: string
  /** Adds a quiet "optional" after the label. Fields without it are required. */
  optional?: boolean
  /** Extra classes, used to line the label up with the first line of its field. */
  className?: string
  /** A small plain label above the field, instead of the handwritten note in the margin. */
  compact?: boolean
}

/** A field's name, written by hand in the margin of the sheet (above the field on phones). */
export function FieldLabel({
  htmlFor,
  children,
  optional = false,
  className = '',
  compact = false,
}: FieldLabelProps) {
  if (compact) {
    return (
      <label htmlFor={htmlFor} className="block text-[0.8rem] font-medium text-ink-soft">
        {children}
        {optional && <span className="font-normal opacity-75"> (optional)</span>}
      </label>
    )
  }

  return (
    <label
      htmlFor={htmlFor}
      className={`block font-hand text-xl leading-tight text-grape md:pr-6 md:pl-12 md:text-right md:text-2xl ${className}`}
    >
      {children}
      {optional && <span className="font-sans text-xs text-ink-soft md:block"> (optional)</span>}
    </label>
  )
}

/** Helper text under a field. */
export const hintText = 'text-sm text-ink-soft'
