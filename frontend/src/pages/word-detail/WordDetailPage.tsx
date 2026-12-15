import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { RETURN_STATE } from '../../hooks/useScrollMemory.ts'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'
import { DeleteWord } from './DeleteWord.tsx'
import { Sheet } from './Sheet.tsx'
import { WordMemoryAid } from './WordMemoryAid.tsx'
import { WordSheet } from './WordSheet.tsx'
import { WordSkeleton } from './WordSkeleton.tsx'

/**
 * The page for one word, at /app/words/:id. Loads the word and shows it large on a notebook
 * sheet, with links back to the list and to the edit form, and a button to delete it.
 */
export function WordDetailPage() {
  // The route always has an id; the empty string only keeps the types simple.
  const { id = '' } = useParams()
  const { data: loaded, error, loading, reload } = useLoad(id, () => wordsApi.get(id))
  // The word as saved from this page (after adding a memory aid to its notes), else as loaded.
  const [saved, setSaved] = useState<Word | null>(null)
  const word = saved?.id === id ? saved : loaded
  usePageTitle(word?.term ?? 'Word')
  // Only to name the word's topic. If this fails the page still works, without the name.
  const { data: topics } = useLoad('topics', () => topicsApi.list())
  const topic = topics?.find((candidate) => candidate.id === word?.topicId)
  // The list the word lives in: its topic, the words without one, or (not known yet) all topics.
  const listPath = !word
    ? paths.notebook
    : word.topicId
      ? paths.topic(word.topicId)
      : paths.unsorted

  /** Picks what to draw under the back link: a message, the skeleton or the word. */
  function renderContent() {
    if (error?.status === 404) {
      return (
        <Message title="This word is not in your notebook">
          <p className="mt-3 text-lg text-ink-soft">It may have been deleted.</p>
          <Link to={paths.notebook} className={`${primaryButton} mt-6`}>
            See all your words
          </Link>
        </Message>
      )
    }

    if (error) {
      return (
        <Message title="This word did not load">
          <p role="alert" className="mt-3 text-lg wrap-anywhere text-ink-soft">
            {error.message}
          </p>
          <button type="button" className={`${primaryButton} mt-6`} onClick={reload}>
            Try again
          </button>
        </Message>
      )
    }

    if (loading || !word) return <WordSkeleton />

    return (
      <>
        <WordSheet word={word} topic={topic} />
        <WordMemoryAid key={word.id} word={word} onSaved={setSaved} />
        <div className="mt-6 flex flex-wrap items-start justify-between gap-3">
          <Link to={paths.editWord(word.id)} className={quietButton}>
            Edit
          </Link>
          {/* The key gives every word its own delete flow: a confirmation left open for
              one word must never carry over to another. */}
          <DeleteWord key={word.id} id={word.id} backTo={listPath} />
        </div>
      </>
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      {/* Like the browser's Back button: the list opens where it was scrolled. */}
      <Link
        to={listPath}
        state={RETURN_STATE}
        className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-full pr-3 text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
      >
        <span aria-hidden>←</span>
        {topic ? `Back to ${topic.name}` : 'Back to your words'}
      </Link>

      {renderContent()}
    </div>
  )
}

interface MessageProps {
  title: string
  children: ReactNode
}

/** A short message on the sheet, for when there is no word to show. */
function Message({ title, children }: MessageProps) {
  return (
    <Sheet>
      <h1 className="font-display text-3xl leading-tight font-[380] tracking-[-0.02em] md:text-4xl">
        {title}
      </h1>
      {children}
    </Sheet>
  )
}
