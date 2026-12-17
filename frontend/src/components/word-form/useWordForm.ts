import { useState } from 'react'
import type { Word } from '../../types/word.ts'
import { useDuplicate } from './duplicates.ts'
import { commitDraft, tagField } from './tags.ts'
import { usePennyFill } from './usePennyFill.ts'
import { useWordSave } from './useWordSave.ts'
import {
  fieldIds,
  initialValues,
  TEXT_FIELDS,
  validate,
  type TextFieldName,
  type WordFormValues,
} from './wordInput.ts'

interface WordFormOptions {
  word?: Word
  defaultTopicId: string | null
  initial?: Partial<WordFormValues>
  onSaved?: (saved: Word) => void
  onSavedAndNext?: (saved: Word) => void
  idPrefix: string
}

/**
 * Everything the word form holds, for either of its looks: the text of each field and when its
 * error may show, the tags and the topic, the duplicate warning, Penny's fill (see
 * `usePennyFill`) and the save (see `useWordSave`). The options are `WordForm`'s props.
 */
export function useWordForm({
  word,
  defaultTopicId,
  initial,
  onSaved,
  onSavedAndNext,
  idPrefix,
}: WordFormOptions) {
  const ids = fieldIds(idPrefix)
  const canAddAnother = Boolean(onSavedAndNext) && !word

  const [values, setValues] = useState(() => ({ ...initialValues(word), ...initial }))
  const [tags, setTags] = useState(() => tagField(word?.tags))
  const [topicId, setTopicId] = useState(word ? word.topicId : defaultTopicId)
  // A field's error is shown only after the user has left it, or has tried to save.
  const [visited, setVisited] = useState<TextFieldName[]>([])
  const [triedToSave, setTriedToSave] = useState(false)
  /**
   * In the pop-up the notes field waits behind an "Add notes" button, to keep the form short.
   * It starts open when the word already has notes, or the form was opened with some.
   */
  const [notesOpen, setNotesOpen] = useState(() => Boolean(word?.notes || initial?.notes))
  // The date written in the corner of the sheet: today for a new word, else when it was added.
  const [dateLabel] = useState(() =>
    (word ? new Date(word.createdAt) : new Date()).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    }),
  )

  const errors = validate(values)
  // A word with the same term already in the notebook: a warning only, saving still works.
  const { duplicate, remember } = useDuplicate(values.term, word?.id)

  const save = useWordSave({
    word,
    values,
    setValues,
    tags,
    topicId,
    canAddAnother,
    onSaved,
    checkFields,
    onNextWord: startNextWord,
  })
  const penny = usePennyFill({ values, setValues, onWrite: save.clearIssues })

  /** Shows every field's error and commits the tag being typed; the tags to save, or null. */
  function checkFields(): string[] | null {
    setTriedToSave(true)

    // Text left in the tag input counts as a tag. If it is not allowed, saving stops so that
    // it is not thrown away without a word.
    const committed = commitDraft(tags)
    setTags(committed)

    const firstInvalid =
      TEXT_FIELDS.find((name) => errors[name]) ?? (committed.error ? 'tags' : undefined)
    if (firstInvalid) {
      // Notes too long can only be typed in an open field, but make sure it is on screen.
      if (firstInvalid === 'notes') setNotesOpen(true)
      document.getElementById(ids[firstInvalid])?.focus()
      return null
    }
    return committed.tags
  }

  /**
   * After "Save & add another": a clean form for the next word, with the same topic and tags,
   * and the cursor back in the term field.
   */
  function startNextWord(saved: Word, keptTags: string[]) {
    remember(saved)
    setValues(initialValues())
    setNotesOpen(false)
    setTags(tagField(keptTags))
    penny.reset()
    setVisited([])
    setTriedToSave(false)
    document.getElementById(ids.term)?.focus()
    onSavedAndNext?.(saved)
  }

  /** The learner typed in a text field: it is theirs now, and Penny's corrections are void. */
  function changeText(name: TextFieldName, text: string) {
    setValues((current) => ({ ...current, [name]: text }))
    penny.takeOver(name)
    // Penny's corrections were for the old text.
    save.clearIssues()
  }

  function changePartOfSpeech(value: WordFormValues['partOfSpeech']) {
    setValues((current) => ({ ...current, partOfSpeech: value }))
    penny.takeOver('partOfSpeech')
  }

  return {
    ids,
    canAddAnother,
    values,
    changeText,
    changePartOfSpeech,
    /** Penny's memory aid went into the notes. */
    setNotes: (notes: string) => setValues((current) => ({ ...current, notes })),
    /** The learner left a field: from now on its error shows. */
    leave: (name: TextFieldName) => setVisited((current) => [...current, name]),
    /** The error to show under a field, once it is time to show it. */
    errorOf: (name: TextFieldName) =>
      triedToSave || visited.includes(name) ? errors[name] : undefined,
    tags,
    setTags,
    topicId,
    setTopicId,
    notesOpen,
    openNotes: () => setNotesOpen(true),
    dateLabel,
    duplicate,
    penny,
    save,
  }
}
