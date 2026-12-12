import { useState, type FormEvent } from 'react'
import { ApiError } from '../../api/http.ts'
import { libraryApi } from '../../api/library.ts'
import { Modal } from '../../components/Modal.tsx'
import { errorText, primaryButton, quietButton } from '../../components/styles.ts'
import { TopicSelect } from '../../components/word-form/TopicSelect.tsx'
import type { LibraryWord } from '../../types/library.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'

interface AddWordDialogProps {
  /** The shared topic the word is in. */
  sharedTopic: { id: string; name: string }
  /** The word to add, or null while the pop-up is closed. */
  word: LibraryWord | null
  /** The reader's topics, to pick from. */
  topics: Topic[]
  onClose: () => void
  /** Called with the reader's new word, once the pop-up has closed. */
  onAdded: (word: Word) => void
}

/**
 * The pop-up behind a shared word's "Add" button: the reader picks which of their topics the
 * copy goes into, or none (unsorted). A topic of theirs with the shared topic's name is picked
 * to start with.
 */
export function AddWordDialog({ sharedTopic, word, topics, onClose, onAdded }: AddWordDialogProps) {
  return (
    <Modal
      open={word !== null}
      onClose={onClose}
      labelledBy="add-word-title"
      focusId="add-word-topic"
      width="max-w-[28rem]"
    >
      <div className="rounded-3xl bg-white shadow-[0_20px_50px_-24px_rgba(50,44,82,0.45)] ring-1 ring-ink/10">
        <header className="flex items-center justify-between gap-4 pt-4 pr-4 pl-6">
          <h2 id="add-word-title" className="font-display text-xl tracking-[-0.01em] wrap-anywhere">
            {word ? `Add “${word.term}”` : 'Add a word'}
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

        {word && (
          <AddWordForm
            // The form starts again for each word.
            key={word.id}
            sharedTopic={sharedTopic}
            word={word}
            topics={topics}
            onCancel={onClose}
            onAdded={(added) => {
              onClose()
              onAdded(added)
            }}
          />
        )}
      </div>
    </Modal>
  )
}

interface AddWordFormProps {
  sharedTopic: { id: string; name: string }
  word: LibraryWord
  topics: Topic[]
  onCancel: () => void
  onAdded: (word: Word) => void
}

function AddWordForm({ sharedTopic, word, topics, onCancel, onAdded }: AddWordFormProps) {
  const sameName = topics.find(
    (topic) => topic.name.toLowerCase() === sharedTopic.name.toLowerCase(),
  )
  // Undefined until the reader picks: until then the topic with the same name, which may
  // only arrive once the topics have loaded.
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const topicId = picked === undefined ? (sameName?.id ?? null) : picked
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setFailure(null)
    try {
      onAdded(await libraryApi.copyWord(sharedTopic.id, word.id, topicId))
    } catch (cause) {
      setFailure(cause instanceof ApiError ? cause.message : 'Could not add. Please try again.')
      setBusy(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
      aria-label={`Add “${word.term}”`}
      className="space-y-5 px-6 pt-3 pb-5"
    >
      <p className="text-[0.95rem] leading-relaxed text-ink-soft">
        A copy goes into your notebook. It is yours to change, and starts fresh in your reviews.
      </p>

      <TopicSelect
        id="add-word-topic"
        topics={topics}
        value={topicId}
        onChange={(id) => {
          setPicked(id)
          setFailure(null)
        }}
        compact
      />

      <div role="alert">{failure && <p className={`${errorText} text-xs!`}>{failure}</p>}</div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className={`${quietButton} px-4 py-2 text-sm`}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className={`${primaryButton} min-w-28 px-4 py-2 text-sm`}
        >
          {busy ? 'Adding…' : 'Add word'}
        </button>
      </div>
    </form>
  )
}
