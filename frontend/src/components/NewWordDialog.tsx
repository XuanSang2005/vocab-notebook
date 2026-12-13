import { useId, useState } from 'react'
import type { Topic } from '../types/topic.ts'
import type { Word } from '../types/word.ts'
import { Modal } from './Modal.tsx'
import type { NewWordInitial } from './newWord.ts'
import { WordForm } from './word-form/WordForm.tsx'
import { fieldIds } from './word-form/wordInput.ts'

interface NewWordDialogProps {
  open: boolean
  onClose: () => void
  /**
   * Called after each word is saved: once the pop-up has closed after "Save word", or with the
   * pop-up still open, ready for the next word, after "Save & add another".
   */
  onSaved: (word: Word) => void
  /** The user's topics, offered in the "Topic" field. */
  topics: Topic[]
  /** The topic a new word starts in: the topic page this pop-up was opened from, if any. */
  topicId?: string | null
  /** What the first word's fields start with. The next words after "Save & add another" start blank. */
  initial?: NewWordInitial
}

/**
 * The pop-up for adding a word: a small card with the compact word form, opened over the list.
 * Closing it without saving keeps what was typed, so an accidental Escape loses nothing.
 * "Save & add another" keeps it open with a clean form (same topic and tags) for the next word.
 */
export function NewWordDialog({
  open,
  onClose,
  onSaved,
  topics,
  topicId = null,
  initial,
}: NewWordDialogProps) {
  // Changing the key gives the next word a blank sheet.
  const [sheet, setSheet] = useState(0)
  // Its own ids, so they never meet the ids of a form on the page behind (the edit page's).
  const idPrefix = `new-word${useId()}`
  const titleId = `${idPrefix}-title`
  const ids = fieldIds(idPrefix)
  const startsWith = sheet === 0 ? initial : undefined

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      // With the word written already, the meaning is what is left to write.
      focusId={startsWith?.term ? ids.meaning : ids.term}
    >
      <div className="rounded-3xl bg-white shadow-[0_20px_50px_-24px_rgba(50,44,82,0.45)] ring-1 ring-ink/10">
        <header className="flex items-center justify-between gap-4 pt-4 pr-4 pl-6">
          <h2 id={titleId} className="font-display text-xl tracking-[-0.01em]">
            New word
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

        <WordForm
          key={sheet}
          compact
          idPrefix={idPrefix}
          topics={topics}
          defaultTopicId={topicId}
          initial={startsWith}
          onCancel={onClose}
          onSavedAndNext={onSaved}
          onSaved={(word) => {
            setSheet((n) => n + 1)
            onSaved(word)
            onClose()
          }}
        />
      </div>
    </Modal>
  )
}
