/**
 * Class names for writing on the composer sheet (see WordForm): each field is a row with its
 * name in the paper's margin and a borderless input sitting on a dashed line.
 */

/** A field row. From `md` up the label sits in the margin, to the left of the margin line. */
export const fieldRow = 'md:grid md:grid-cols-[12.5rem_minmax(0,1fr)]'

/** The part of a row to the right of the margin line: the input and its messages. */
export const fieldBody = 'mt-1 min-w-0 md:mt-0 md:pl-7'

/** The dashed line a field is written on. It turns solid while the field has focus. */
export const paperLine =
  'border-b-2 border-dashed border-ink/15 transition-colors duration-200 focus-within:border-solid focus-within:border-grape'

/** An input or textarea with no box of its own, only the line under it. */
export const paperInput =
  'block w-full border-b-2 border-dashed border-ink/15 bg-transparent pb-2 caret-grape transition-colors duration-200 placeholder:text-ink-soft/45 focus:border-solid focus:border-grape focus:outline-none aria-invalid:border-solid aria-invalid:border-[#b3261e]'

/**
 * The compact look, used in the "New word" pop-up: the label sits above its field, text is
 * smaller, and the line under a field is thin and solid.
 */
export const compactLine =
  'border-b border-ink/15 transition-[border-color,box-shadow] duration-200 focus-within:border-grape focus-within:shadow-[0_1px_0_0_var(--color-grape)]'

export const compactInput =
  'block w-full border-b border-ink/15 bg-transparent pb-1.5 caret-grape transition-[border-color,box-shadow] duration-200 placeholder:text-ink-soft/50 focus:border-grape focus:shadow-[0_1px_0_0_var(--color-grape)] focus:outline-none aria-invalid:border-[#b3261e] aria-invalid:shadow-[0_1px_0_0_#b3261e]'
