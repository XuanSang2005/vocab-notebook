/**
 * Class names shared by the notebook pages, so buttons and fields look the same everywhere.
 * Use them on <button>, <Link> or <input>: `className={primaryButton}`.
 */

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-[translate,box-shadow,background-color,color] duration-200 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:pointer-events-none disabled:opacity-50'

/** The one main action on a page. */
export const primaryButton = `${buttonBase} bg-grape px-5 py-2.5 text-white shadow-[0_12px_24px_-12px_rgba(109,92,232,0.7)] hover:-translate-y-0.5 hover:bg-[#5f4ee0]`

/** Secondary actions: cancel, edit, back. */
export const quietButton = `${buttonBase} bg-white px-5 py-2.5 text-ink ring-1 ring-ink/10 hover:ring-grape/50`

/** Actions that destroy something, such as delete. */
export const dangerButton = `${buttonBase} bg-[#fde3e3] px-5 py-2.5 text-[#b3261e] hover:bg-[#fbd0d0]`

/** Text inputs and textareas. */
export const field =
  'w-full rounded-2xl bg-white px-4 py-3 text-ink ring-1 ring-ink/15 placeholder:text-ink-soft/60 transition-shadow focus:outline-none focus:ring-2 focus:ring-grape aria-invalid:ring-2 aria-invalid:ring-[#b3261e]'

/** A tag shown on a pastel card. */
export const tagChip = 'inline-block rounded-full bg-white/70 px-2.5 py-1 text-sm text-ink-soft'

/** Red text under a field, or for a failed action. */
export const errorText = 'text-sm text-[#b3261e]'
