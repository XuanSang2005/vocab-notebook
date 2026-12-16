import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import type { Word } from '../../types/word.ts'
import { Modal } from '../Modal.tsx'
import { errorText, primaryButton, quietButton } from '../styles.ts'
import { countLabel } from '../word-list/filters.ts'
import { DialogHeader } from './DialogHeader.tsx'
import { downloadText, fileNameFor, toAnkiFile, toCsvFile, type AnkiDecks } from './exportFiles.ts'

/** The name of the Anki deck that holds every word, with a deck for each topic inside it. */
const NOTEBOOK_DECK = 'Inkling'

/** Which words to export: those of one topic (null: those without a topic), or all of them. */
export type ExportScope = { topicId: string | null } | 'all'

interface ExportDialogProps {
  open: boolean
  onClose: () => void
  scope: ExportScope
}

/** The "Export words" pop-up: download the words as a file for Anki, or as CSV. */
export function ExportDialog({ open, onClose, scope }: ExportDialogProps) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="export-dialog-title" width="max-w-[34rem]">
      <div className="rounded-3xl bg-white shadow-[0_20px_50px_-24px_rgba(50,44,82,0.45)] ring-1 ring-ink/10">
        <DialogHeader id="export-dialog-title" title="Export words" onClose={onClose} />
        {/* Drawn only while open, so the words are loaded as they are now. */}
        {open && <ExportChoices scope={scope} onClose={onClose} />}
      </div>
    </Modal>
  )
}

function ExportChoices({ scope, onClose }: { scope: ExportScope; onClose: () => void }) {
  const wordsLoad = useLoad('words', () => wordsApi.list())
  const topicsLoad = useLoad('topics', () => topicsApi.list())
  const error = wordsLoad.error ?? topicsLoad.error

  if (error) {
    return (
      <div className="space-y-4 px-6 pt-4 pb-5">
        <p role="alert" className={errorText}>
          Your words could not be loaded. {error.message}
        </p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              wordsLoad.reload()
              topicsLoad.reload()
            }}
            className={`${quietButton} px-4 py-2 text-sm`}
          >
            Try again
          </button>
        </div>
      </div>
    )
  }

  if (!wordsLoad.data || !topicsLoad.data) {
    return (
      <p role="status" className="px-6 pt-4 pb-6 text-sm text-ink-soft">
        Loading your words…
      </p>
    )
  }

  const topics = new Map(topicsLoad.data.map((topic) => [topic.id, topic.name]))
  let words: Word[]
  let name: string
  let decks: AnkiDecks
  if (scope === 'all') {
    words = wordsLoad.data
    name = NOTEBOOK_DECK
    // A deck inside the notebook's deck for each topic: "Inkling::Travel".
    decks = {
      deckOf: (word) => {
        const topicName = word.topicId ? topics.get(word.topicId) : undefined
        return topicName ? `${NOTEBOOK_DECK}::${topicName}` : NOTEBOOK_DECK
      },
    }
  } else {
    words = wordsLoad.data.filter((word) => word.topicId === scope.topicId)
    name = (scope.topicId && topics.get(scope.topicId)) || 'Unsorted'
    decks = { deck: name }
  }
  const baseName = fileNameFor(name)
  const empty = words.length === 0

  return (
    <div className="space-y-4 px-6 pt-2 pb-5">
      <p className="text-sm text-ink-soft">
        {empty
          ? 'There are no words to export yet.'
          : `${countLabel(words.length)} from ${scope === 'all' ? 'your whole notebook' : name}.`}
      </p>

      <ExportChoice
        title="For Anki"
        description="A text file Anki imports as it is (File › Import): the word, its pronunciation and part of speech on the front; the meaning, example and notes on the back; your tags as Anki tags."
        button="Download for Anki"
        disabled={empty}
        onDownload={() =>
          downloadText(`${baseName}-anki.txt`, toAnkiFile(words, decks), 'text/plain')
        }
      />
      <ExportChoice
        title="As CSV"
        description="For a spreadsheet, or to import here again: one row per word, with the columns term, meaning, example, ipa, partOfSpeech, tags, notes and focus (the key words of a phrase)."
        button="Download CSV"
        disabled={empty}
        onDownload={() => downloadText(`${baseName}.csv`, toCsvFile(words), 'text/csv')}
      />

      <div className="flex justify-end">
        <button type="button" onClick={onClose} className={`${quietButton} px-4 py-2 text-sm`}>
          Done
        </button>
      </div>
    </div>
  )
}

interface ExportChoiceProps {
  title: string
  description: string
  button: string
  disabled: boolean
  onDownload: () => void
}

/** One kind of file: what it is for, and its download button. */
function ExportChoice({ title, description, button, disabled, onDownload }: ExportChoiceProps) {
  return (
    <section className="rounded-2xl bg-paper/70 p-4 ring-1 ring-ink/10">
      <h3 className="font-medium">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-ink-soft">{description}</p>
      <button
        type="button"
        onClick={onDownload}
        disabled={disabled}
        className={`${primaryButton} mt-3 px-4 py-2 text-sm`}
      >
        {button}
      </button>
    </section>
  )
}
