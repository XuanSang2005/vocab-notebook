interface FieldLabelProps {
  /** The id of the input this label names. */
  htmlFor: string
  children: string
  /** Adds a quiet "optional" after the label. Fields without it are required. */
  optional?: boolean
}

/** The label above a form field. */
export function FieldLabel({ htmlFor, children, optional = false }: FieldLabelProps) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">
      {children}
      {optional && <span className="font-normal text-ink-soft"> (optional)</span>}
    </label>
  )
}

/** Helper text under a field. */
export const hintText = 'text-sm text-ink-soft'
