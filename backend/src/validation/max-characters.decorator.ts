import { ValidateBy, type ValidationOptions } from 'class-validator'

/**
 * Counts characters the way PostgreSQL's varchar(n) does: an emoji such as 🙂 is one character,
 * although JavaScript's `.length` says 2.
 */
export function countCharacters(text: string): number {
  return Array.from(text).length
}

/**
 * Validation rule: the value is a string of at most `max` characters.
 *
 * Used instead of class-validator's own @MaxLength, which counts some emoji as shorter than
 * PostgreSQL does. With this rule, text that passes validation always fits a varchar(max) column.
 */
export function MaxCharacters(max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'maxCharacters',
      constraints: [max],
      validator: {
        validate: (value: unknown) => typeof value === 'string' && countCharacters(value) <= max,
        defaultMessage: () => `$property must be at most ${max} characters`,
      },
    },
    options,
  )
}
