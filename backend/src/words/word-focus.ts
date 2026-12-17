import { focusInTerm } from '@inkling/shared'
import { ValidateBy, type ValidationOptions } from 'class-validator'

/*
 * A word's key words (`focus`) are read by `focusInTerm` from @inkling/shared
 * (shared/src/focus.ts), the same function the frontend uses. What stays here is the
 * class-validator rule built on it, which only the server needs.
 */

/**
 * Validation rule for a body that has the term too (a new word, a word of an import): the key
 * words are words of the body's `term` (see `focusInTerm`). A term that is itself not valid
 * is reported by its own rules, so it is not held against the key words.
 */
export function FocusInTerm(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'focusInTerm',
      validator: {
        validate: (value: unknown, args) => {
          const term = (args?.object as { term?: unknown } | undefined)?.term
          if (typeof term !== 'string' || term === '') return true
          return typeof value === 'string' && focusInTerm(term, value) !== null
        },
      },
    },
    options,
  )
}
