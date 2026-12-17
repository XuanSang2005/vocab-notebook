import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type KeyboardEvent,
  type SetStateAction,
} from 'react'
import { useNavigate } from 'react-router'
import { AGENT_CONNECTED, checkWord, type WordIssue } from '../../api/agent.ts'
import { wordsApi } from '../../api/words.ts'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'
import type { TagFieldValue } from './tags.ts'
import { useOnScreen } from './useOnScreen.ts'
import { initialValues, toWordInput, type WordFormValues } from './wordInput.ts'

/** How long the "kept" stamp shows before the saved word opens, in milliseconds. */
const STAMP_TIME = 450

/** How long "Saved “…”" stays after "Save & add another", in milliseconds. */
const SAVED_NOTE_TIME = 4000

/** The text Penny proof-reads, as one string: two forms with the same text give the same one. */
const textOf = (values: WordFormValues) =>
  JSON.stringify([values.term.trim(), values.meaning.trim(), values.example.trim()])

interface WordSaveOptions {
  /** The word being changed; undefined for a new one. */
  word?: Word
  values: WordFormValues
  setValues: Dispatch<SetStateAction<WordFormValues>>
  tags: TagFieldValue
  topicId: string | null
  /** True when the form has a "Save & add another" button. */
  canAddAnother: boolean
  /** See `WordForm`'s prop of the same name. */
  onSaved?: (saved: Word) => void
  /**
   * Checks the fields when the learner asks to save, and shows what is wrong. Returns the tags
   * to save, or null to stop: nothing is sent then.
   */
  checkFields: () => string[] | null
  /**
   * After "Save & add another" saved `saved`: clears the form for the next word, keeping
   * `keptTags`.
   */
  onNextWord: (saved: Word, keptTags: string[]) => void
}

/**
 * Saving the word form: Penny proof-reads the text first (once per text), her corrections wait
 * for the learner's choice, then the word is sent. A save shows the "kept" stamp and opens the
 * word; "Save & add another" clears the form for the next word instead.
 */
export function useWordSave({
  word,
  values,
  setValues,
  tags,
  topicId,
  canAddAnother,
  onSaved,
  checkFields,
  onNextWord,
}: WordSaveOptions) {
  const navigate = useNavigate()
  // True while this form is on screen. If the user leaves during a save (Cancel, the top bar),
  // the answer that arrives later must not pull them to another page.
  const onScreen = useOnScreen()

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  /** True while Penny is proof-reading the word, before it is saved. */
  const [checking, setChecking] = useState(false)
  /** What Penny would correct. Shown until the user decides, or types again. */
  const [issues, setIssues] = useState<WordIssue[]>([])
  // The text that may be saved without asking Penny (again): text she found nothing wrong
  // with, text the user chose to keep, and the text of a word that is only being edited.
  const approvedText = useRef(word ? textOf(initialValues(word)) : null)
  /** True from the moment the word is saved until the next page opens: shows the stamp. */
  const [kept, setKept] = useState(false)
  /** True when the save in progress was asked for with "Save & add another". */
  const [savingNext, setSavingNext] = useState(false)
  /** "Saved “…”", shown for a moment after "Save & add another". */
  const [savedNote, setSavedNote] = useState<string | null>(null)
  // Which button asked for the save. A ref, because the save itself may come later: after
  // Penny's corrections, from her panel's buttons.
  const nextAfterSave = useRef(false)

  // `saving` (state) only changes on the next render. This ref changes at once, so a second
  // submit fired before that render is still stopped.
  const saveInFlight = useRef(false)
  const saveButton = useRef<HTMLButtonElement>(null)

  // A disabled button drops keyboard focus. When a save fails the button is enabled again,
  // so put the focus back for people who do not use a mouse.
  useEffect(() => {
    if (saveError) saveButton.current?.focus()
  }, [saveError])

  useEffect(() => {
    if (!savedNote) return
    const timer = window.setTimeout(() => setSavedNote(null), SAVED_NOTE_TIME)
    return () => window.clearTimeout(timer)
  }, [savedNote])

  /**
   * Ctrl+Enter or Cmd+Enter saves from any field, including the multi-line ones. With Shift
   * too it is "Save & add another", where the form has that button.
   */
  const saveWithShortcut = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      nextAfterSave.current = canAddAnother && event.shiftKey
      event.currentTarget.requestSubmit()
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (saveInFlight.current) return
    const tagsToSave = checkFields()
    if (tagsToSave === null) return

    saveInFlight.current = true
    setSaveError(null)

    // Penny proof-reads the word first, unless this exact text has been through her already.
    if (AGENT_CONNECTED && approvedText.current !== textOf(values)) {
      setChecking(true)
      let found: WordIssue[] = []
      try {
        const { term, meaning, example } = toWordInput(values, tagsToSave, topicId)
        found = await checkWord({ term, meaning, example })
      } catch {
        // Penny cannot be reached or is too slow: the word is saved without her.
      }
      if (!onScreen.current) return
      setChecking(false)
      if (found.length > 0) {
        // Stop here and let the user decide; nothing is saved yet.
        saveInFlight.current = false
        setIssues(found)
        return
      }
    }

    await save(values, tagsToSave)
  }

  /** Sends the word to the API. `text` is what to save: the form's text, or a corrected copy. */
  async function save(text: WordFormValues, tagsToSave: string[]) {
    saveInFlight.current = true
    const next = canAddAnother && nextAfterSave.current
    setSaving(true)
    setSavingNext(next)
    setSaveError(null)
    setIssues([])
    approvedText.current = textOf(text)
    const input = toWordInput(text, tagsToSave, topicId, word)
    try {
      const saved = word ? await wordsApi.update(word.id, input) : await wordsApi.create(input)
      if (!onScreen.current) return
      if (next) {
        startNextWord(saved, tagsToSave)
        return
      }
      // Let the "kept" stamp land, then open the word.
      setKept(true)
      window.setTimeout(() => {
        if (!onScreen.current) return
        if (onSaved) onSaved(saved)
        else navigate(paths.word(saved.id))
      }, STAMP_TIME)
    } catch (cause) {
      // Nothing typed is touched here, so the user can simply try again.
      saveInFlight.current = false
      setSaving(false)
      setSaveError(
        cause instanceof Error ? cause.message : 'Something went wrong. Please try again.',
      )
    }
  }

  /** After "Save & add another": the form is ready for the next word, with nothing pending. */
  function startNextWord(saved: Word, keptTags: string[]) {
    approvedText.current = null
    saveInFlight.current = false
    setSaving(false)
    setSavingNext(false)
    setSavedNote(`Saved “${saved.term}”`)
    onNextWord(saved, keptTags)
  }

  /** Takes one of Penny's corrections into the form. */
  function applySuggestion(issue: WordIssue) {
    const corrected = { ...values, [issue.field]: issue.suggestion }
    const remaining = issues.filter((other) => other.field !== issue.field)
    setValues(corrected)
    setIssues(remaining)
    // With every correction taken, the text is as Penny wants it: no need to ask her again.
    if (remaining.length === 0) approvedText.current = textOf(corrected)
  }

  /** Takes every correction and saves. */
  function applyAllSuggestions() {
    const corrected = { ...values }
    for (const issue of issues) corrected[issue.field] = issue.suggestion
    setValues(corrected)
    void save(corrected, tags.tags)
  }

  return {
    handleSubmit,
    saveWithShortcut,
    /** Notes which button asked for the save: true for "Save & add another". */
    chooseNext: (next: boolean) => {
      nextAfterSave.current = next
    },
    saveButton,
    saving,
    savingNext,
    checking,
    busy: saving || checking,
    kept,
    saveError,
    savedNote,
    issues,
    /** Penny's corrections were for the old text: the learner typed, or she wrote something. */
    clearIssues: () => setIssues([]),
    applySuggestion,
    applyAllSuggestions,
    /** Saves the text as the learner typed it, Penny's corrections aside. */
    keepAsTyped: () => void save(values, tags.tags),
  }
}

/** The state and actions of a word form's save, as `useWordSave` gives them. */
export type WordSave = ReturnType<typeof useWordSave>
