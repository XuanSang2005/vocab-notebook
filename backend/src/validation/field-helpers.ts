/** Small helpers the DTOs of every resource use to clean up and check a field. */

/**
 * Removes the spaces around a piece of text.
 * Anything that is not a string is returned untouched, so the validation rules can reject it.
 */
export function trimText(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value
}

/** Like `trimText`, but text that is empty after trimming becomes null ("no example"). */
export function trimTextOrNull(value: unknown): unknown {
  const trimmed = trimText(value)
  return trimmed === '' ? null : trimmed
}

/**
 * For @ValidateIf: true when the field was sent at all (a field left out of the body is
 * undefined). Unlike @IsOptional, this still checks a field that was sent as null.
 */
export function wasSent(_body: unknown, value: unknown): boolean {
  return value !== undefined
}
