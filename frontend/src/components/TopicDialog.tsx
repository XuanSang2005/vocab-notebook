import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/http.ts'
import { topicsApi } from '../api/topics.ts'
import {
  TOPIC_COLORS,
  TOPIC_LIMITS,
  TOPIC_TONES,
  type Topic,
  type TopicColor,
} from '../types/topic.ts'
import { Modal } from './Modal.tsx'
import { errorText, primaryButton, quietButton } from './styles.ts'
import { compactInput } from './word-form/paper.ts'

interface TopicDialogProps {
  open: boolean
  onClose: () => void
  /** The topic to change. Leave it out to create a new one. */
  topic?: Topic
  /** Called with the saved topic, once the pop-up has closed. */
  onSaved: (topic: Topic) => void
}

/** The pop-up for creating or changing a topic: its name and its colour. */
export function TopicDialog({ open, onClose, topic, onSaved }: TopicDialogProps) {
  // Changing the key gives the next topic a blank form.
  const [form, setForm] = useState(0)

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="topic-dialog-title"
      focusId="topic-name"
      width="max-w-[31rem]"
    >
      <div className="rounded-3xl bg-white shadow-[0_20px_50px_-24px_rgba(50,44,82,0.45)] ring-1 ring-ink/10">
        <header className="flex items-center justify-between gap-4 pt-4 pr-4 pl-6">
          <h2 id="topic-dialog-title" className="font-display text-xl tracking-[-0.01em]">
            {topic ? 'Edit topic' : 'New topic'}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="relative grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition-colors duration-200 before:absolute before:-inset-1 hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-4 fill-none stroke-current stroke-[1.75]"
            >
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <TopicForm
          key={`${topic?.id ?? 'new'}-${form}`}
          topic={topic}
          onCancel={onClose}
          onSaved={(saved) => {
            setForm((n) => n + 1)
            onClose()
            onSaved(saved)
          }}
        />
      </div>
    </Modal>
  )
}

interface TopicFormProps {
  topic?: Topic
  onCancel: () => void
  onSaved: (topic: Topic) => void
}

function TopicForm({ topic, onCancel, onSaved }: TopicFormProps) {
  const [name, setName] = useState(topic?.name ?? '')
  const [color, setColor] = useState<TopicColor>(topic?.color ?? 'peach')
  const [triedToSave, setTriedToSave] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const trimmed = name.trim()
  let nameError: string | null = null
  if (trimmed === '') nameError = 'Give the topic a name.'
  else if (trimmed.length > TOPIC_LIMITS.nameMax)
    nameError = `Keep the name to ${TOPIC_LIMITS.nameMax} characters or fewer.`
  const shownError = triedToSave ? nameError : null

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setTriedToSave(true)
    if (nameError) {
      document.getElementById('topic-name')?.focus()
      return
    }

    setSaving(true)
    setFailure(null)
    const input = { name: trimmed, color }
    try {
      onSaved(topic ? await topicsApi.update(topic.id, input) : await topicsApi.create(input))
    } catch (cause) {
      setSaving(false)
      // The API explains itself here, for example that the name is already taken.
      setFailure(cause instanceof ApiError ? cause.message : 'Could not save the topic.')
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label={topic ? 'Edit topic' : 'New topic'}
      className="space-y-5 px-6 pt-4 pb-5"
    >
      <div>
        <label htmlFor="topic-name" className="block text-[0.8rem] font-medium text-ink-soft">
          Name
        </label>
        <input
          id="topic-name"
          type="text"
          value={name}
          placeholder="Travel, Food, Work…"
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value)
            setFailure(null)
          }}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError ? 'topic-name-error' : undefined}
          className={`${compactInput} mt-1 text-base`}
        />
        {shownError && (
          <p id="topic-name-error" className={`${errorText} mt-1.5 text-xs!`}>
            {shownError}
          </p>
        )}
      </div>

      <fieldset>
        <legend className="text-[0.8rem] font-medium text-ink-soft">Colour</legend>
        <div className="mt-2 flex flex-wrap gap-2.5">
          {TOPIC_COLORS.map((option) => (
            <label key={option} className="relative cursor-pointer">
              <input
                type="radio"
                name="topic-color"
                value={option}
                checked={color === option}
                onChange={() => setColor(option)}
                className="peer sr-only"
              />
              {/* The round swatch; the ring shows which one is chosen or has the focus. */}
              <span
                className={`block size-9 rounded-full ring-1 ring-ink/10 transition-shadow duration-200 peer-checked:ring-2 peer-checked:ring-grape peer-checked:ring-offset-2 peer-focus-visible:ring-2 peer-focus-visible:ring-grape peer-focus-visible:ring-offset-2 ${TOPIC_TONES[option]}`}
              />
              <span className="sr-only">{option}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <div role="alert" className="mr-auto min-w-0">
          {failure && <p className={`${errorText} text-xs!`}>{failure}</p>}
        </div>
        <button type="button" onClick={onCancel} className={`${quietButton} px-4 py-2 text-sm`}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className={`${primaryButton} min-w-28 px-4 py-2 text-sm`}
        >
          {saving ? 'Saving…' : topic ? 'Save changes' : 'Create topic'}
        </button>
      </div>
    </form>
  )
}
