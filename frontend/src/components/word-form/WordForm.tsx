import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  AGENT_CONNECTED,
  checkWord,
  fillWord,
  type FillWordContext,
  type WordFill,
  type WordIssue,
} from '../../api/agent.ts'
import { ApiError } from '../../api/http.ts'
import { wordsApi } from '../../api/words.ts'
import { MemoryAid } from '../memory-aid/MemoryAid.tsx'
import { errorText, primaryButton, quietButton } from '../styles.ts'
import { paths } from '../../routes.ts'
import type { Topic } from '../../types/topic.ts'
import { WORD_LIMITS, type PartOfSpeech, type Word } from '../../types/word.ts'
import { DuplicateNotice } from './DuplicateNotice.tsx'
import { useDuplicate } from './duplicates.ts'
import { PartOfSpeechSelect } from './PartOfSpeechSelect.tsx'
import { partOfSpeechLabel } from './partOfSpeech.ts'
import { PennyFill, type FillStatus } from './PennyFill.tsx'
import { PennyOffer } from './PennyMark.tsx'
import { TagInput } from './TagInput.tsx'
import { SpellingSuggestions } from './SpellingSuggestions.tsx'
import { commitDraft, tagField } from './tags.ts'
import { TextField } from './TextField.tsx'
import { TopicSelect } from './TopicSelect.tsx'
import {
  fieldIds,
  initialValues,
  TEXT_FIELDS,
  toWordInput,
  validate,
  type TextFieldName,
  type WordFormValues,
} from './wordInput.ts'

/** How long the "kept" stamp shows before the saved word opens, in milliseconds. */
const STAMP_TIME = 450

/** How long "Saved “…”" stays after "Save & add another", in milliseconds. */
const SAVED_NOTE_TIME = 4000

/** The fields "Fill with Penny" can write, in the order they are named. */
type FillField = 'meaning' | 'example' | 'ipa' | 'partOfSpeech' | 'focus'
const FILL_FIELDS: FillField[] = ['meaning', 'example', 'ipa', 'partOfSpeech', 'focus']
const FILL_NAMES: Record<FillField, string> = {
  meaning: 'meaning',
  example: 'example',
  ipa: 'pronunciation',
  partOfSpeech: 'part of speech',
  focus: 'key words',
}

/** True for a field "Fill with Penny" can write. */
const isFillField = (name: keyof WordFormValues): name is FillField =>
  (FILL_FIELDS as string[]).includes(name)

/** "a", "a and b", "a, b and c". */
function listOf(names: string[]): string {
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** What Penny proposes for each field, trimmed. An empty text means she has nothing for it. */
function proposalOf(fill: WordFill): Pick<WordFormValues, FillField> {
  return {
    meaning: fill.meaningVi.trim(),
    example: fill.example.trim(),
    ipa: fill.ipa.trim(),
    partOfSpeech: fill.partOfSpeech,
    // Only for a phrase: a single word is its own key word.
    focus: fill.focus?.trim() ?? '',
  }
}

/** The text Penny proof-reads, as one string: two forms with the same text give the same one. */
const textOf = (values: WordFormValues) =>
  JSON.stringify([values.term.trim(), values.meaning.trim(), values.example.trim()])

interface WordFormProps {
  /** The word to change. Leave it out to add a new word. */
  word?: Word
  /** The user's topics, for the "Topic" field. The field is left out when there are none. */
  topics?: Topic[]
  /** The topic a new word starts in, for example the topic page it is added from. */
  defaultTopicId?: string | null
  /** What a new word's fields start with, for example a word picked up on another site. */
  initial?: Partial<WordFormValues>
  /**
   * Called once the word is saved and the "kept" stamp has shown. Without it the form opens
   * the saved word's page.
   */
  onSaved?: (saved: Word) => void
  /**
   * Adds a "Save & add another" button (new words only): it saves, then clears the text for
   * the next word, keeping the topic and the tags, and calls this instead of `onSaved`.
   */
  onSavedAndNext?: (saved: Word) => void
  /**
   * Starts the id of every input (see `fieldIds`). Two forms in one page, such as the edit
   * page and the top bar's pop-up, need different ones.
   */
  idPrefix?: string
  /** Called by the Cancel button. Without it Cancel is a link back to the previous page. */
  onCancel?: () => void
  /**
   * The small, plain look for the pop-up: labels above the fields, smaller text, and no
   * paper of its own (the pop-up draws the card around it).
   */
  compact?: boolean
}

/**
 * The form for one word. Its full look is a sheet of the notebook that is written on
 * directly (the edit page); `compact` gives the small plain version for the pop-up.
 * Without `word` it adds a new word; with `word` it starts filled in and saves changes to it.
 */
export function WordForm({
  word,
  topics = [],
  defaultTopicId = null,
  initial,
  onSaved,
  onSavedAndNext,
  onCancel,
  compact = false,
  idPrefix = 'word',
}: WordFormProps) {
  const navigate = useNavigate()
  const ids = fieldIds(idPrefix)
  const canAddAnother = Boolean(onSavedAndNext) && !word

  const [values, setValues] = useState(() => ({ ...initialValues(word), ...initial }))
  const [tags, setTags] = useState(() => tagField(word?.tags))
  const [topicId, setTopicId] = useState(word ? word.topicId : defaultTopicId)
  // A field's error is shown only after the user has left it, or has tried to save.
  const [visited, setVisited] = useState<TextFieldName[]>([])
  const [triedToSave, setTriedToSave] = useState(false)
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
  /**
   * In the pop-up the notes field waits behind an "Add notes" button, to keep the form short.
   * It starts open when the word already has notes, or the form was opened with some.
   */
  const [notesOpen, setNotesOpen] = useState(() => Boolean(word?.notes || initial?.notes))
  /** Where "Fill with Penny" stands, and what to say about it. */
  const [fill, setFill] = useState<{ status: FillStatus; message: string }>({
    status: 'idle',
    message: '',
  })
  /** The fields Penny filled in that the learner has not changed since: they get a marker. */
  const [filledByPenny, setFilledByPenny] = useState<FillField[]>([])
  /** Penny's proposals for fields the learner had already filled in, shown under them. */
  const [offers, setOffers] = useState<Partial<Record<FillField, string>>>({})
  /** The meanings Penny offers as chips: hers first, then the other common ones. */
  const [meaningChoices, setMeaningChoices] = useState<string[]>([])
  // Counts "Fill with Penny" requests. Changing the term counts as well, so an answer that
  // comes back for an older request (or an older term) is dropped.
  const fillRequest = useRef(0)
  // The form's values as last drawn, for an answer that arrives after the learner typed more.
  const latestValues = useRef(values)
  useEffect(() => {
    latestValues.current = values
  })
  // Which button asked for the save. A ref, because the save itself may come later: after
  // Penny's corrections, from her panel's buttons.
  const nextAfterSave = useRef(false)
  // The date written in the corner of the sheet: today for a new word, else when it was added.
  const [dateLabel] = useState(() =>
    (word ? new Date(word.createdAt) : new Date()).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    }),
  )

  // `saving` (state) only changes on the next render. This ref changes at once, so a second
  // submit fired before that render is still stopped.
  const saveInFlight = useRef(false)
  const saveButton = useRef<HTMLButtonElement>(null)

  // True while this form is on screen. If the user leaves during a save (Cancel, the top bar),
  // the answer that arrives later must not pull them to another page.
  const onScreen = useRef(true)
  useEffect(() => {
    onScreen.current = true
    return () => {
      onScreen.current = false
    }
  }, [])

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

  const errors = validate(values)
  // A word with the same term already in the notebook: a warning only, saving still works.
  const { duplicate, remember } = useDuplicate(values.term, word?.id)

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

  /** Forgets what Penny filled in for an older term, and drops any answer still on its way. */
  function forgetFill() {
    fillRequest.current++
    setFill((current) => (current.status === 'idle' ? current : { status: 'idle', message: '' }))
    setOffers((current) => (Object.keys(current).length === 0 ? current : {}))
    setMeaningChoices((current) => (current.length === 0 ? current : []))
  }

  /** The learner changed a field: it is theirs now, so Penny's marker and proposal go. */
  function takeOver(name: keyof WordFormValues) {
    if (name === 'term') {
      forgetFill()
      return
    }
    if (!isFillField(name)) return
    setFilledByPenny((current) =>
      current.includes(name) ? current.filter((field) => field !== name) : current,
    )
    setOffers((current) => {
      if (!(name in current)) return current
      const rest = { ...current }
      delete rest[name]
      return rest
    })
  }

  /** Writes Penny's text into fields, with her marker on them. */
  function writeFromPenny(patch: Partial<Pick<WordFormValues, FillField>>) {
    const fields = Object.keys(patch) as FillField[]
    setValues((current) => ({ ...current, ...patch }))
    setFilledByPenny((current) => [
      ...current.filter((field) => !fields.includes(field)),
      ...fields,
    ])
    setOffers((current) => {
      const rest = { ...current }
      for (const field of fields) delete rest[field]
      return rest
    })
    // Penny's corrections were for the old text.
    setIssues([])
  }

  /**
   * Asks Penny to fill in the word from its term. Only empty fields are written; when every
   * field is filled in already, her proposals are shown under the fields instead.
   */
  async function fillWithPenny() {
    const term = values.term.trim()
    if (term === '' || fill.status === 'loading') return
    const request = ++fillRequest.current
    setFill({ status: 'loading', message: 'Penny is reading the word…' })
    setOffers({})
    setMeaningChoices([])

    // What the learner has written already tells Penny which sense of the word they mean.
    const context: FillWordContext = {}
    if (values.meaning.trim()) context.meaning = values.meaning.trim()
    if (values.example.trim()) context.example = values.example.trim()
    if (values.partOfSpeech) context.partOfSpeech = values.partOfSpeech

    let answer: WordFill
    try {
      answer = await fillWord(term, Object.keys(context).length > 0 ? context : undefined)
    } catch (cause) {
      if (!onScreen.current || request !== fillRequest.current) return
      setFill({
        status: 'error',
        message:
          cause instanceof ApiError
            ? cause.message
            : 'Penny could not fill in this word. Please try again.',
      })
      return
    }
    if (!onScreen.current || request !== fillRequest.current) return

    const proposal = proposalOf(answer)
    const current = latestValues.current
    const empty = FILL_FIELDS.filter(
      (field) => proposal[field] !== '' && current[field].trim() === '',
    )
    const choices = (answer.alternatives ?? []).map((meaning) => meaning.trim()).filter(Boolean)
    setMeaningChoices(
      choices.length > 0 ? [...new Set([proposal.meaning, ...choices].filter(Boolean))] : [],
    )

    if (empty.length > 0) {
      const patch: Partial<Pick<WordFormValues, FillField>> = {}
      for (const field of empty) Object.assign(patch, { [field]: proposal[field] })
      writeFromPenny(patch)
      setFill({
        status: 'done',
        message: `Penny filled in the ${listOf(empty.map((field) => FILL_NAMES[field]))}. Check before saving.`,
      })
      return
    }

    // Nothing was empty: what the learner wrote stays, and Penny's ideas wait under the fields.
    const proposals: Partial<Record<FillField, string>> = {}
    for (const field of FILL_FIELDS) {
      if (proposal[field] !== '' && proposal[field] !== current[field].trim()) {
        proposals[field] = proposal[field]
      }
    }
    setOffers(proposals)
    setFill({
      status: 'done',
      message:
        Object.keys(proposals).length > 0
          ? 'Everything is filled in already. Penny’s ideas are under the fields.'
          : 'Penny has nothing to add.',
    })
  }

  /** Penny's proposal for a field the learner had filled in, with its "Use" button. */
  const offerFor = (field: FillField) => {
    const suggestion = offers[field]
    if (suggestion === undefined) return undefined
    return (
      <div className={compact ? undefined : 'text-sm'}>
        <PennyOffer
          field={FILL_NAMES[field]}
          suggestion={
            field === 'partOfSpeech' ? partOfSpeechLabel(suggestion as PartOfSpeech) : suggestion
          }
          onUse={() =>
            writeFromPenny({ [field]: suggestion } as Partial<Pick<WordFormValues, FillField>>)
          }
        />
      </div>
    )
  }

  /** The props every text field needs, built from the field's name. */
  const textField = (name: TextFieldName) => ({
    id: ids[name],
    value: values[name],
    onChange: (text: string) => {
      setValues((current) => ({ ...current, [name]: text }))
      takeOver(name)
      // Penny's corrections were for the old text.
      setIssues([])
    },
    onBlur: () => setVisited((current) => [...current, name]),
    error: triedToSave || visited.includes(name) ? errors[name] : undefined,
    filledByPenny: isFillField(name) && filledByPenny.includes(name),
    notice: isFillField(name) ? offerFor(name) : undefined,
  })

  /** The "Part of speech" list's props. */
  const partOfSpeechField = {
    id: ids.partOfSpeech,
    value: values.partOfSpeech,
    onChange: (value: WordFormValues['partOfSpeech']) => {
      setValues((current) => ({ ...current, partOfSpeech: value }))
      takeOver('partOfSpeech')
    },
    filledByPenny: filledByPenny.includes('partOfSpeech'),
    notice: offerFor('partOfSpeech'),
  }

  // "Fill with Penny", under the term.
  const pennyFill = AGENT_CONNECTED && (
    <PennyFill
      status={fill.status}
      message={fill.message}
      canFill={values.term.trim() !== ''}
      onFill={() => void fillWithPenny()}
      meanings={meaningChoices}
      currentMeaning={values.meaning}
      onPickMeaning={(meaning) => writeFromPenny({ meaning })}
      compact={compact}
    />
  )

  // "Suggest a memory aid", under the notes. Penny's ideas go into the notes only when the
  // learner adds them, under what is there, and are saved with the word like anything typed.
  const memoryAid = AGENT_CONNECTED && (
    <MemoryAid
      term={values.term}
      meaning={values.meaning}
      partOfSpeech={values.partOfSpeech}
      example={values.example}
      notes={values.notes}
      onAdd={(notes) => setValues((current) => ({ ...current, notes }))}
      compact={compact}
    />
  )

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (saveInFlight.current) return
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
      return
    }

    saveInFlight.current = true
    setSaveError(null)

    // Penny proof-reads the word first, unless this exact text has been through her already.
    if (AGENT_CONNECTED && approvedText.current !== textOf(values)) {
      setChecking(true)
      let found: WordIssue[] = []
      try {
        const { term, meaning, example } = toWordInput(values, committed.tags, topicId)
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

    await save(values, committed.tags)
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

  /**
   * After "Save & add another": a clean form for the next word, with the same topic and tags,
   * and the cursor back in the term field.
   */
  function startNextWord(saved: Word, keptTags: string[]) {
    remember(saved)
    setValues(initialValues())
    setNotesOpen(false)
    setTags(tagField(keptTags))
    forgetFill()
    setFilledByPenny([])
    setVisited([])
    setTriedToSave(false)
    approvedText.current = null
    saveInFlight.current = false
    setSaving(false)
    setSavingNext(false)
    setSavedNote(`Saved “${saved.term}”`)
    document.getElementById(ids.term)?.focus()
    onSavedAndNext?.(saved)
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

  // Penny's corrections, when she has some: drawn above the form's buttons.
  const suggestions = issues.length > 0 && (
    <SpellingSuggestions
      issues={issues}
      typed={values}
      onUse={applySuggestion}
      onUseAll={applyAllSuggestions}
      onKeep={() => void save(values, tags.tags)}
      busy={saving}
    />
  )
  const busy = saving || checking

  const cancel = onCancel ? (
    <button
      type="button"
      onClick={onCancel}
      className={compact ? `${quietButton} px-4 py-2 text-sm` : quietButton}
    >
      Cancel
    </button>
  ) : (
    <Link to={word ? paths.word(word.id) : paths.notebook} className={quietButton}>
      Cancel
    </Link>
  )
  const saveLabel = kept
    ? 'Kept!'
    : checking
      ? 'Penny is checking…'
      : saving && !savingNext
        ? 'Saving…'
        : word
          ? 'Save changes'
          : 'Save word'

  // The second save button, for adding several words in a row.
  const addAnotherButton = (className: string) =>
    canAddAnother && (
      <button
        type="submit"
        disabled={busy}
        onClick={() => {
          nextAfterSave.current = true
        }}
        aria-keyshortcuts="Shift+Control+Enter Shift+Meta+Enter"
        title="Shift + Ctrl/⌘ + Enter"
        className={className}
      >
        {saving && savingNext ? 'Saving…' : 'Save & add another'}
      </button>
    )

  // "Saved “…”" after "Save & add another". Always in the page, so it is announced.
  const savedStatus = (className: string) => (
    <p role="status" className={className}>
      {savedNote && (
        <>
          <span aria-hidden className="mr-1 text-leaf-deep">
            ✓
          </span>
          {savedNote}
        </>
      )}
    </p>
  )

  const duplicateNotice = duplicate && <DuplicateNotice word={duplicate} />
  // Key words matter only for a phrase; the field stays while it holds something.
  const showKeyWords = values.term.trim().includes(' ') || values.focus.trim() !== ''

  if (compact) {
    return (
      // `noValidate`: the messages below replace the browser's own pop-up bubbles.
      <form
        noValidate
        onSubmit={handleSubmit}
        onKeyDown={saveWithShortcut}
        aria-label={word ? 'Edit word' : 'New word'}
        className="relative"
      >
        <div className="space-y-4 px-6 pt-4 pb-5">
          <TextField
            {...textField('term')}
            notice={duplicateNotice}
            label="Word or phrase"
            placeholder="new word"
            max={WORD_LIMITS.termMax}
            autoFocus={!word}
            compact
            inputClassName="text-base"
          />
          {pennyFill}
          {showKeyWords && (
            <TextField
              {...textField('focus')}
              {...KEY_WORDS_FIELD}
              compact
              inputClassName="text-base"
            />
          )}
          <div className="grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2">
            <TextField
              {...textField('ipa')}
              label="Pronunciation"
              placeholder="/ˈæp.əl/"
              max={WORD_LIMITS.ipaMax}
              optional
              compact
              inputClassName="h-9 text-base"
            />
            <PartOfSpeechSelect {...partOfSpeechField} compact />
          </div>
          <TextField
            {...textField('meaning')}
            label="Meaning"
            placeholder="what it means, in your own words"
            max={WORD_LIMITS.meaningMax}
            multiline
            compact
            inputClassName="text-base leading-normal"
          />
          <TextField
            {...textField('example')}
            label="Example"
            placeholder="a sentence that uses it"
            max={WORD_LIMITS.exampleMax}
            multiline
            optional
            compact
            inputClassName="text-base leading-normal"
          />
          {notesOpen ? (
            <TextField
              {...textField('notes')}
              {...NOTES_FIELD}
              autoFocus={!word?.notes && !initial?.notes}
              compact
              inputClassName="text-base leading-normal"
            />
          ) : (
            <button
              type="button"
              onClick={() => setNotesOpen(true)}
              className="-my-1 inline-flex min-h-9 items-center gap-1.5 rounded-full text-sm font-medium text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
            >
              <span aria-hidden className="text-base leading-none">
                +
              </span>
              Add notes
            </button>
          )}
          {notesOpen && memoryAid}
          {topics.length > 0 && (
            <TopicSelect
              id={ids.topic}
              topics={topics}
              value={topicId}
              onChange={setTopicId}
              compact
            />
          )}
          <TagInput id={ids.tags} label="Tags" value={tags} onChange={setTags} compact />
          {suggestions}
        </div>

        {/* Pressed onto the card when the word is saved, just before the pop-up closes. */}
        <p
          aria-hidden
          className={`pointer-events-none absolute right-6 bottom-18 -rotate-12 rounded-full border-2 border-grape px-3 font-hand text-2xl text-grape transition-[opacity,scale] duration-300 ease-spring ${
            kept ? 'scale-100 opacity-100' : 'scale-150 opacity-0'
          }`}
        >
          kept ✓
        </p>

        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-2 px-6 pb-5">
          <div className="mr-auto min-w-0">
            {/* Always in the page, so screen readers announce the message when it appears. */}
            <div role="alert">
              {saveError && <p className={`${errorText} text-xs!`}>Not saved. {saveError}</p>}
            </div>
            {!saveError && savedStatus('text-xs text-ink-soft')}
          </div>
          {cancel}
          {/* While Penny's corrections are shown, her panel holds the save buttons. */}
          {issues.length === 0 && addAnotherButton(`${quietButton} px-4 py-2 text-sm`)}
          {issues.length === 0 && (
            <button
              ref={saveButton}
              type="submit"
              disabled={busy}
              onClick={() => {
                nextAfterSave.current = false
              }}
              className={`${primaryButton} min-w-28 px-4 py-2 text-sm`}
            >
              {saveLabel}
            </button>
          )}
        </div>
      </form>
    )
  }

  return (
    <div className="relative">
      {/* Two more sheets underneath, so the page reads as the top of a pad of paper. */}
      <div
        aria-hidden
        className="absolute inset-0 translate-y-3 rotate-[1.2deg] rounded-[2rem] bg-white/60 ring-1 ring-ink/5"
      />
      <div
        aria-hidden
        className="absolute inset-0 translate-y-1.5 -rotate-[0.8deg] rounded-[2rem] bg-white/80 ring-1 ring-ink/5"
      />

      {/* `noValidate`: the messages below replace the browser's own pop-up bubbles. */}
      <form
        noValidate
        onSubmit={handleSubmit}
        onKeyDown={saveWithShortcut}
        aria-label={word ? 'Edit word' : 'New word'}
        className="relative overflow-hidden rounded-[2rem] bg-white shadow-[0_50px_100px_-50px_rgba(109,92,232,0.5)] ring-1 ring-ink/5"
      >
        {/* The paper: dots, a margin line and three punched holes. */}
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(circle,rgba(109,92,232,0.14)_1px,transparent_1.5px)] bg-[size:22px_22px]"
        />
        <div aria-hidden className="absolute inset-y-0 left-10 w-px bg-blush/35 md:left-50" />
        <div
          aria-hidden
          className="absolute inset-y-0 left-3.5 flex flex-col justify-around py-16 md:left-5"
        >
          {[0, 1, 2].map((hole) => (
            <span
              key={hole}
              className="size-3.5 rounded-full bg-paper shadow-[inset_0_1px_2px_rgba(50,44,82,0.28)]"
            />
          ))}
        </div>

        <p
          aria-hidden
          className="absolute top-5 right-7 font-hand text-xl text-ink-soft md:right-10"
        >
          {dateLabel}
        </p>

        <div className="relative space-y-7 pt-14 pr-6 pb-10 pl-14 md:space-y-9 md:pt-16 md:pr-12 md:pb-12 md:pl-0">
          <TextField
            {...textField('term')}
            notice={duplicateNotice}
            label="Word or phrase"
            placeholder="new word"
            max={WORD_LIMITS.termMax}
            autoFocus={!word}
            inputClassName="font-display text-3xl leading-tight tracking-tight md:text-4xl"
            labelClassName="md:pt-2.5"
          />
          {pennyFill && <div className="-mt-4 md:-mt-6 md:pl-57">{pennyFill}</div>}
          {showKeyWords && (
            <TextField {...textField('focus')} {...KEY_WORDS_FIELD} inputClassName="text-lg" />
          )}
          <TextField
            {...textField('ipa')}
            label="Pronunciation"
            placeholder="/ˈæp.əl/"
            max={WORD_LIMITS.ipaMax}
            optional
            inputClassName="text-lg"
          />
          <PartOfSpeechSelect {...partOfSpeechField} />
          <TextField
            {...textField('meaning')}
            label="Meaning"
            placeholder="what it means, in your own words"
            max={WORD_LIMITS.meaningMax}
            multiline
            inputClassName="text-lg leading-normal"
          />
          <TextField
            {...textField('example')}
            label="Example"
            placeholder="a sentence that uses it"
            max={WORD_LIMITS.exampleMax}
            multiline
            optional
            inputClassName="text-lg leading-normal text-grape"
          />
          <TextField
            {...textField('notes')}
            {...NOTES_FIELD}
            inputClassName="text-lg leading-normal"
          />
          {memoryAid && <div className="-mt-4 md:-mt-6 md:pl-57">{memoryAid}</div>}
          {topics.length > 0 && (
            <TopicSelect id={ids.topic} topics={topics} value={topicId} onChange={setTopicId} />
          )}
          <TagInput id={ids.tags} label="Tags" value={tags} onChange={setTags} />
          {suggestions && <div className="md:pl-57">{suggestions}</div>}
        </div>

        {/* Pressed onto the page when the word is saved, just before the next page opens. */}
        <p
          aria-hidden
          className={`pointer-events-none absolute right-8 bottom-28 -rotate-12 rounded-full border-[3px] border-grape px-5 py-1 font-hand text-4xl text-grape transition-[opacity,scale] duration-300 ease-spring md:right-14 ${
            kept ? 'scale-100 opacity-100' : 'scale-150 opacity-0'
          }`}
        >
          kept ✓
        </p>

        <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-dashed border-ink/15 bg-paper/70 py-4 pr-6 pl-14 md:pr-12 md:pl-57">
          <div className="min-w-0">
            {/* Always in the page, so screen readers announce the message when it appears. */}
            <div role="alert">
              {saveError && <p className={errorText}>Not saved. {saveError}</p>}
            </div>
            {!saveError && savedNote && savedStatus('text-sm text-ink-soft')}
            {!saveError && !savedNote && (
              <p className="hidden text-sm text-ink-soft md:block">
                <kbd className={keyCap}>Ctrl</kbd> or <kbd className={keyCap}>⌘</kbd> +{' '}
                <kbd className={keyCap}>Enter</kbd> to save
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            {cancel}
            {/* While Penny's corrections are shown, her panel holds the save buttons. */}
            {issues.length === 0 && addAnotherButton(quietButton)}
            {issues.length === 0 && (
              <button
                ref={saveButton}
                type="submit"
                disabled={busy}
                onClick={() => {
                  nextAfterSave.current = false
                }}
                className={`${primaryButton} min-w-36`}
              >
                {saveLabel}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}

/** What the notes field looks like in both forms. */
const NOTES_FIELD = {
  label: 'Notes',
  placeholder: 'a memory trick, words it goes with, where you met it',
  max: WORD_LIMITS.notesMax,
  multiline: true,
  optional: true,
}

/** What the key words field looks like in both forms. */
const KEY_WORDS_FIELD = {
  label: 'Key words',
  hint: 'The part of the phrase you most need to remember, such as “meet” in “meet hygiene standards”. Review gaps ask only for it. Leave it empty and Penny picks it before your review.',
  placeholder: 'the words to practise',
  max: WORD_LIMITS.focusMax,
  optional: true,
}

/** A small key, as drawn in keyboard hints. */
const keyCap = 'rounded-md bg-white px-1.5 py-0.5 font-sans text-xs text-ink ring-1 ring-ink/15'
