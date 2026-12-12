import type { ChangeEvent, ReactNode } from 'react'
import { errorText } from '../styles.ts'
import { FieldLabel, hintText } from './FieldLabel.tsx'
import { PennyMark, pennyTint } from './PennyMark.tsx'
import { compactInput, fieldBody, fieldRow, paperInput } from './paper.ts'

/** The character counter appears once this share of the limit is used. */
const COUNTER_FROM = 0.8

interface TextFieldProps {
  id: string
  label: string
  /** Helper text under the field. */
  hint?: string
  /** Faint text shown while the field is empty. */
  placeholder?: string
  value: string
  onChange: (value: string) => void
  /** Called when the user leaves the field. */
  onBlur: () => void
  /** The message to show under the field. Leave undefined until it is time to show it. */
  error?: string
  /** A note under the field that does not stop saving, such as a warning. */
  notice?: ReactNode
  /** True while the text is what Penny filled in and the learner has not changed it. */
  filledByPenny?: boolean
  /** The most characters allowed, counted after trimming. */
  max: number
  optional?: boolean
  /** Draws a textarea instead of a one-line input. */
  multiline?: boolean
  /** Puts the cursor in this field when the page opens. */
  autoFocus?: boolean
  /** Extra classes for the input, for example a larger font. */
  inputClassName?: string
  /** Extra classes for the label, to line it up with the first line of the input. */
  labelClassName?: string
  /** The small look used in the pop-up: label above the field, smaller text. */
  compact?: boolean
}

/**
 * One text field written on the sheet: its name in the margin, an input or textarea on a
 * dashed line, helper text, error message and a character counter that appears near the limit.
 */
export function TextField({
  id,
  label,
  hint,
  placeholder,
  value,
  onChange,
  onBlur,
  error,
  notice,
  filledByPenny = false,
  max,
  optional = false,
  multiline = false,
  autoFocus = false,
  inputClassName = '',
  labelClassName = '',
  compact = false,
}: TextFieldProps) {
  // Spaces at the ends are dropped before saving, so they do not count.
  const length = value.trim().length
  const showCounter = length >= max * COUNTER_FROM

  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const counterId = `${id}-counter`
  const noticeId = `${id}-notice`
  const pennyId = `${id}-penny`
  // Screen readers read these after the label, when the field gets focus.
  const describedBy = [
    hint && hintId,
    error && errorId,
    filledByPenny && pennyId,
    notice && noticeId,
    showCounter && counterId,
  ]
    .filter(Boolean)
    .join(' ')

  // What the input and the textarea have in common.
  const control = {
    id,
    value,
    placeholder,
    autoFocus,
    autoComplete: 'off',
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
    onBlur,
    'aria-required': !optional,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
  }

  const inputLook = `${compact ? compactInput : paperInput} ${filledByPenny ? pennyTint : ''}`
  // Small print under the field: helper text, error, counter.
  const small = compact ? 'text-xs!' : ''

  return (
    <div className={compact ? undefined : fieldRow}>
      <FieldLabel htmlFor={id} optional={optional} className={labelClassName} compact={compact}>
        {label}
      </FieldLabel>

      <div className={compact ? 'mt-1' : fieldBody}>
        {multiline ? (
          // `field-sizing` lets the textarea grow with its text where the browser supports it.
          <textarea
            {...control}
            rows={2}
            className={`${inputLook} [field-sizing:content] resize-none ${inputClassName}`}
          />
        ) : (
          <input {...control} type="text" className={`${inputLook} ${inputClassName}`} />
        )}

        <div className={`mt-1.5 flex items-start justify-between gap-4 ${small}`}>
          <div className="space-y-1">
            {hint && (
              <p id={hintId} className={`${hintText} ${small}`}>
                {hint}
              </p>
            )}
            {error && (
              <p id={errorId} className={`${errorText} ${small}`}>
                {error}
              </p>
            )}
            {filledByPenny && (
              <div className={compact ? 'text-xs' : 'text-sm'}>
                <PennyMark id={pennyId} />
              </div>
            )}
            {notice && (
              <div id={noticeId} className={small}>
                {notice}
              </div>
            )}
          </div>
          {showCounter && (
            <p
              id={counterId}
              className={`shrink-0 tabular-nums ${length > max ? errorText : hintText} ${small}`}
            >
              {length} / {max} <span className="sr-only">characters</span>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
