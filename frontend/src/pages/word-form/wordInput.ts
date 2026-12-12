import { WORD_LIMITS, type Word, type WordInput } from '../../types/word.ts'

/** The text fields of the form, exactly as typed (not trimmed yet). Tags are kept apart. */
export interface WordFormValues {
  term: string
  meaning: string
  example: string
}

/** The name of one text field. */
export type TextFieldName = keyof WordFormValues

/** The text fields from top to bottom: the order in which the first invalid one is looked for. */
export const TEXT_FIELDS: TextFieldName[] = ['term', 'meaning', 'example']

/** What the form starts with: empty when adding, the saved word when editing. */
export function initialValues(word?: Word): WordFormValues {
  return {
    term: word?.term ?? '',
    meaning: word?.meaning ?? '',
    example: word?.example ?? '',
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

  return errors
}

/** Builds what is sent to the API: trimmed text, and `null` for an example left empty. */
export function toWordInput(values: WordFormValues, tags: string[]): WordInput {
  const example = values.example.trim()
  return {
    term: values.term.trim(),
    meaning: values.meaning.trim(),
    example: example === '' ? null : example,
    tags,
  }
}
