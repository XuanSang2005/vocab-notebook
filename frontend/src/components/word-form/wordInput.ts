import { focusInTerm } from '../../types/focus.ts'
import { WORD_LIMITS, type PartOfSpeech, type Word, type WordInput } from '../../types/word.ts'

/**
 * The fields of the form, exactly as typed (not trimmed yet). Tags and the topic are kept
 * apart. An empty `partOfSpeech` stands for "none" (a <select> cannot hold null).
 */
export interface WordFormValues {
  term: string
  meaning: string
  example: string
  /** How the term is said, in IPA, for example "/ˈæp.əl/". */
  ipa: string
  partOfSpeech: PartOfSpeech | ''
  /** The learner's own notes, possibly over several lines. */
  notes: string
  /** The key words of a phrase: the part review gaps ask for (see types/focus.ts). */
  focus: string
}

/** The name of one text field: every field but the part of speech, which is a list. */
export type TextFieldName = Exclude<keyof WordFormValues, 'partOfSpeech'>

/**
 * The id of each input of a form whose ids start with `prefix`. Labels and messages point at
 * these, and after a failed save the first invalid field is found by its id to move the cursor
 * there.
 */
export function fieldIds(prefix: string) {
  return {
    term: `${prefix}-term`,
    meaning: `${prefix}-meaning`,
    example: `${prefix}-example`,
    ipa: `${prefix}-ipa`,
    partOfSpeech: `${prefix}-part-of-speech`,
    notes: `${prefix}-notes`,
    focus: `${prefix}-focus`,
    tags: `${prefix}-tags`,
    topic: `${prefix}-topic`,
  }
}

/** The text fields from top to bottom: the order in which the first invalid one is looked for. */
export const TEXT_FIELDS: TextFieldName[] = ['term', 'focus', 'ipa', 'meaning', 'example', 'notes']

/** What the form starts with: empty when adding, the saved word when editing. */
export function initialValues(word?: Word): WordFormValues {
  return {
    term: word?.term ?? '',
    meaning: word?.meaning ?? '',
    example: word?.example ?? '',
    ipa: word?.ipa ?? '',
    partOfSpeech: word?.partOfSpeech ?? '',
    notes: word?.notes ?? '',
    focus: word?.focus ?? '',
  }
}

/**
 * Checks the text fields the same way the backend does, after trimming.
 * Returns one message per invalid field; a valid form gives an empty object.
 */
export function validate(values: WordFormValues): Partial<Record<TextFieldName, string>> {
  const errors: Partial<Record<TextFieldName, string>> = {}

  const term = values.term.trim()
  if (term === '') {
    errors.term = 'Write the word or phrase you want to keep.'
  } else if (term.length > WORD_LIMITS.termMax) {
    errors.term = `Keep it to ${WORD_LIMITS.termMax} characters or fewer.`
  }

  const meaning = values.meaning.trim()
  if (meaning === '') {
    errors.meaning = 'Write what it means.'
  } else if (meaning.length > WORD_LIMITS.meaningMax) {
    errors.meaning = `Keep the meaning to ${WORD_LIMITS.meaningMax} characters or fewer.`
  }

  if (values.example.trim().length > WORD_LIMITS.exampleMax) {
    errors.example = `Keep the example to ${WORD_LIMITS.exampleMax} characters or fewer.`
  }

  if (values.ipa.trim().length > WORD_LIMITS.ipaMax) {
    errors.ipa = `Keep the pronunciation to ${WORD_LIMITS.ipaMax} characters or fewer.`
  }

  if (values.notes.trim().length > WORD_LIMITS.notesMax) {
    errors.notes = `Keep the notes to ${WORD_LIMITS.notesMax} characters or fewer.`
  }

  const focus = values.focus.trim()
  if (focus !== '' && term !== '' && focusInTerm(term, focus) === null) {
    errors.focus = 'Use one to three words of the phrase, side by side, as it writes them.'
  }

  return errors
}

/**
 * Builds what is sent to the API: trimmed text, and `null` for an example left empty.
 *
 * The pronunciation, the part of speech, the notes and the key words are sent only when they say something new: for a
 * new word when they are filled in, for `saved` (the word being edited) when they differ from
 * what it has. Left out, the API keeps what the word had (none, for a new word).
 */
export function toWordInput(
  values: WordFormValues,
  tags: string[],
  topicId: string | null,
  saved?: Word,
): WordInput {
  const example = values.example.trim()
  const input: WordInput = {
    term: values.term.trim(),
    meaning: values.meaning.trim(),
    example: example === '' ? null : example,
    tags,
    topicId,
  }

  const ipa = values.ipa.trim() || null
  if (ipa !== (saved?.ipa ?? null)) input.ipa = ipa
  const partOfSpeech = values.partOfSpeech || null
  if (partOfSpeech !== (saved?.partOfSpeech ?? null)) input.partOfSpeech = partOfSpeech
  const notes = values.notes.trim() || null
  if (notes !== (saved?.notes ?? null)) input.notes = notes
  // As the term writes them, so "Meet" and "meet" are not a change.
  const focusText = values.focus.trim()
  const focus = focusText === '' ? null : (focusInTerm(input.term, focusText) ?? focusText)
  if (focus !== (saved?.focus ?? null)) input.focus = focus
  return input
}
