import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { wordsApi } from '../../api/words.ts'
import { errorText, primaryButton, quietButton } from '../../components/styles.ts'
import { paths } from '../../routes.ts'
import { WORD_LIMITS, type Word } from '../../types/word.ts'
import { TagInput } from './TagInput.tsx'
import { commitDraft, tagField } from './tags.ts'
import { TextField } from './TextField.tsx'
import {
  initialValues,
  TEXT_FIELDS,
  toWordInput,
  validate,
  type TextFieldName,
} from './wordInput.ts'
import { WordPreview } from './WordPreview.tsx'

/**
 * The id of each input. Labels and messages point at these, and after a failed save the first
 * invalid field is found by its id to move the cursor there.
 */
const FIELD_IDS = {
  term: 'word-term',
  meaning: 'word-meaning',
  example: 'word-example',
  tags: 'word-tags',
}

interface WordFormProps {
  /** The word to change. Leave it out to add a new word. */
  word?: Word
}

/**
 * The form for one word, with a live preview beside it.
 * Without `word` it adds a new word; with `word` it starts filled in and saves changes to it.
 */
export function WordForm({ word }: WordFormProps) {
  const navigate = useNavigate()

  const [values, setValues] = useState(() => initialValues(word))
  const [tags, setTags] = useState(() => tagField(word?.tags))
  // A field's error is shown only after the user has left it, or has tried to save.
  const [visited, setVisited] = useState<TextFieldName[]>([])
  const [triedToSave, setTriedToSave] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [previewDate] = useState(() => (word ? new Date(word.createdAt) : new Date()))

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

  const errors = validate(values)

  /** The props every text field needs, built from the field's name. */
  const textField = (name: TextFieldName) => ({
    id: FIELD_IDS[name],
    value: values[name],
    onChange: (text: string) => setValues((current) => ({ ...current, [name]: text })),
    onBlur: () => setVisited((current) => [...current, name]),
    error: triedToSave || visited.includes(name) ? errors[name] : undefined,
  })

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
      document.getElementById(FIELD_IDS[firstInvalid])?.focus()
      return
    }

    saveInFlight.current = true
    setSaving(true)
    setSaveError(null)
    const input = toWordInput(values, committed.tags)
    try {
      const saved = word ? await wordsApi.update(word.id, input) : await wordsApi.create(input)
      if (onScreen.current) navigate(paths.word(word ? word.id : saved.id))
    } catch (cause) {
      // Nothing typed is touched here, so the user can simply try again.
      saveInFlight.current = false
      setSaving(false)
      setSaveError(
        cause instanceof Error ? cause.message : 'Something went wrong. Please try again.',
      )
    }
  }

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-14">
      {/* `noValidate`: the messages below replace the browser's own pop-up bubbles. */}
      <form
        noValidate
        onSubmit={handleSubmit}
        aria-label={word ? 'Edit word' : 'New word'}
        className="space-y-6"
      >
        <TextField
          {...textField('term')}
          label="Word or phrase"
          max={WORD_LIMITS.termMax}
          autoFocus={!word}
          inputClassName="font-display text-2xl"
        />
        <TextField
          {...textField('meaning')}
          label="Meaning"
          hint="In your own words, so it makes sense to you later."
          max={WORD_LIMITS.meaningMax}
          multiline
        />
        <TextField
          {...textField('example')}
          label="Example"
          hint="One sentence that uses it."
          max={WORD_LIMITS.exampleMax}
          multiline
          optional
        />
        <TagInput id={FIELD_IDS.tags} label="Tags" value={tags} onChange={setTags} />

        <div className="space-y-3 pt-2">
          {/* Always in the page, so screen readers announce the message when it appears. */}
          <div role="alert">{saveError && <p className={errorText}>Not saved. {saveError}</p>}</div>
          <div className="flex flex-wrap gap-3">
            <button ref={saveButton} type="submit" disabled={saving} className={primaryButton}>
              {saving ? 'Saving…' : word ? 'Save changes' : 'Save word'}
            </button>
            <Link to={word ? paths.word(word.id) : paths.notebook} className={quietButton}>
              Cancel
            </Link>
          </div>
        </div>
      </form>

      <div className="lg:sticky lg:top-28 lg:self-start">
        <WordPreview
          term={values.term.trim()}
          meaning={values.meaning.trim()}
          example={values.example.trim()}
          tags={tags.tags}
          date={previewDate}
        />
      </div>
    </div>
  )
}
