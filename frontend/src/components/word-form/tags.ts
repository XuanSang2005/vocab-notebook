import { WORD_LIMITS } from '../../types/word.ts'

/**
 * Everything the tag input holds: the tags already added (the chips), the text still being
 * typed, and why that text could not be added (null when there is nothing to complain about).
 */
export interface TagFieldValue {
  tags: string[]
  draft: string
  error: string | null
}

/** A tag field with these tags and nothing typed yet. */
export function tagField(tags: string[] = []): TagFieldValue {
  return { tags, draft: '', error: null }
}

/**
 * Turns what the user typed into the form a tag is saved in:
 * "  #Phrasal  Verbs " becomes "phrasal-verbs".
 */
export function normaliseTag(typed: string): string {
  return typed.trim().replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, '-')
}

/** Why `tag` (already normalised) cannot be added to `tags`, or null when it can. */
function tagProblem(tag: string, tags: string[]): string | null {
  if (tags.length >= WORD_LIMITS.tagsMax) {
    return `A word can have ${WORD_LIMITS.tagsMax} tags at most. Remove one to add “${tag}”, or clear this box.`
  }
  if (tag.length > WORD_LIMITS.tagMax) {
    return `“${tag}” is too long. A tag can be ${WORD_LIMITS.tagMax} characters at most.`
  }
  if (!WORD_LIMITS.tagPattern.test(tag)) {
    return `“${tag}” will not work as a tag. Use only letters a to z, numbers and single hyphens.`
  }
  return null
}

/**
 * Tries to turn the typed text into a tag.
 * - Nothing typed, or a tag that is already there: the text is cleared and nothing else changes.
 * - A tag that is not allowed: the text stays so the user can fix it, and `error` says why.
 */
export function commitDraft(value: TagFieldValue): TagFieldValue {
  const tag = normaliseTag(value.draft)
  if (tag === '' || value.tags.includes(tag)) {
    return { tags: value.tags, draft: '', error: null }
  }

  const error = tagProblem(tag, value.tags)
  if (error) return { ...value, error }

  return { tags: [...value.tags, tag], draft: '', error: null }
}

/**
 * The new state after the text in the input changes to `text`.
 *
 * A comma finishes a tag, so "travel, food" (typed or pasted) adds "travel" and leaves "food"
 * in the input. Commas are handled here, on the text, and not on the key press, because phone
 * keyboards do not always report which key was pressed.
 */
export function typeDraft(value: TagFieldValue, text: string): TagFieldValue {
  const parts = text.split(',')
  // Everything before a comma is finished; the last part is still being typed.
  const typing = (parts.pop() ?? '').trimStart()

  let next: TagFieldValue = { ...value, error: null }
  for (const [index, part] of parts.entries()) {
    next = commitDraft({ ...next, draft: part })
    if (next.error) {
      // Stop at the first tag that is not allowed and keep it, with what follows, in the input.
      const rest = [...parts.slice(index + 1), typing].filter((piece) => piece.trim() !== '')
      return { ...next, draft: [part, ...rest].join(', ') }
    }
  }
  return { ...next, draft: typing }
}

/** The new state after removing one tag. */
export function removeTag(value: TagFieldValue, tag: string): TagFieldValue {
  const tags = value.tags.filter((existing) => existing !== tag)
  // With a tag gone, text that did not fit before may fit now, so the old complaint is dropped.
  return { ...value, tags, error: null }
}

/** Paper colours for tags, handed out in order and reused when they run out. */
const TAG_TONES = ['bg-mint', 'bg-sky', 'bg-butter', 'bg-rose', 'bg-lilac', 'bg-peach']

/** The colour of the tag at `index`, so a chip in the form and its twin in the preview match. */
export function tagTone(index: number): string {
  return TAG_TONES[index % TAG_TONES.length]!
}
