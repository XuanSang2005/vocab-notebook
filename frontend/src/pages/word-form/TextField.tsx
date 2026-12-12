import type { ChangeEvent } from 'react'
import { errorText, field } from '../../components/styles.ts'
import { FieldLabel, hintText } from './FieldLabel.tsx'

/** The character counter appears once this share of the limit is used. */
const COUNTER_FROM = 0.8

interface TextFieldProps {
  id: string
  label: string
  /** Helper text under the field. */
  hint?: string
  value: string
  onChange: (value: string) => void
  /** Called when the user leaves the field. */
  onBlur: () => void
  /** The message to show under the field. Leave undefined until it is time to show it. */
  error?: string
  /** The most characters allowed, counted after trimming. */
  max: number
  optional?: boolean
  /** Draws a textarea instead of a one-line input. */
  multiline?: boolean
  /** Puts the cursor in this field when the page opens. */
  autoFocus?: boolean
  /** Extra classes for the input, for example a larger font. */
  inputClassName?: string
}

/**
 * One labelled text field of the word form: label, input or textarea, helper text, error
 * message and a character counter that appears near the limit.
 */
export function TextField({
  id,
  label,
  hint,
  value,
  onChange,
  onBlur,
  error,
  max,
  optional = false,
  multiline = false,
  autoFocus = false,
  inputClassName = '',
}: TextFieldProps) {
  // Spaces at the ends are dropped before saving, so they do not count.
  const length = value.trim().length
  const showCounter = length >= max * COUNTER_FROM

  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const counterId = `${id}-counter`
  // Screen readers read these after the label, when the field gets focus.
  const describedBy = [hint && hintId, error && errorId, showCounter && counterId]
    .filter(Boolean)
    .join(' ')

  // What the input and the textarea have in common.
  const control = {
    id,
    value,
    autoFocus,
    autoComplete: 'off',
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
    onBlur,
    'aria-required': !optional,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
  }

  return (
    <div>
      <FieldLabel htmlFor={id} optional={optional}>
        {label}
      </FieldLabel>

      {multiline ? (
        <textarea {...control} rows={3} className={`${field} block resize-y ${inputClassName}`} />
      ) : (
        <input {...control} type="text" className={`${field} ${inputClassName}`} />
      )}

      <div className="mt-1.5 flex items-start justify-between gap-4">
        <div className="space-y-1">
          {hint && (
            <p id={hintId} className={hintText}>
              {hint}
            </p>
          )}
          {error && (
            <p id={errorId} className={errorText}>
              {error}
            </p>
          )}
        </div>
        {showCounter && (
          <p
            id={counterId}
            className={`shrink-0 tabular-nums ${length > max ? errorText : hintText}`}
          >
            {length} / {max} <span className="sr-only">characters</span>
          </p>
        )}
      </div>
    </div>
  )
}
