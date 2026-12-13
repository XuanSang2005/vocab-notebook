import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { NotePaper } from '../../components/NotePaper.tsx'
import { useNewWord, useWordSaved } from '../../components/newWord.ts'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'
import { captureFromParams, sourceNote } from './capture.ts'

/**
 * /app/capture: adds a word picked up on another site, sent by the bookmarklet or the Share
 * menu (see `captureFromParams` for what the address may hold). It opens the "New word"
 * pop-up filled in with the word and its sentence; once saved, it shows the word with a link
 * back to the article. Closed without saving, it goes to the notebook.
 */
export function CapturePage() {
  const [searchParams] = useSearchParams()
  // Something shared while this page is already open is a new capture: start over.
  return <Capture key={searchParams.toString()} params={searchParams} />
}

/** One capture: the pop-up, then the words saved from it. */
function Capture({ params }: { params: URLSearchParams }) {
  usePageTitle('Save a word')
  const openNewWord = useNewWord()
  const capture = useMemo(() => captureFromParams(params), [params])
  const [closed, setClosed] = useState(false)
  const [saved, setSaved] = useState<Word[]>([])

  useWordSaved((word) => setSaved((words) => [...words, word]))

  // The pop-up opens once, when the page does.
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current) return
    opened.current = true
    openNewWord({
      initial: { term: capture.term, example: capture.example, notes: sourceNote(capture) },
      onClose: () => setClosed(true),
    })
  }, [openNewWord, capture])

  if (closed && saved.length === 0) return <Navigate to={paths.notebook} replace />

  const { sourceUrl, sourceTitle } = capture

  if (!closed) {
    // Behind the pop-up: where the word comes from.
    return (
      <div className="mx-auto max-w-xl pt-4 text-center">
        <h1 className="font-display text-3xl tracking-[-0.02em]">Save a word</h1>
        {sourceUrl && (
          <p className="mt-3 text-ink-soft">
            From{' '}
            <a href={sourceUrl} rel="noopener noreferrer" className="underline decoration-ink/30">
              {sourceTitle || hostOf(sourceUrl)}
            </a>
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-xl pt-4">
      <NotePaper size="page" tone="bg-mint" className="py-9 pr-5 sm:pr-8 md:py-12 md:pr-12">
        <p className="origin-left -rotate-2 font-hand text-2xl leading-none text-grape">kept!</p>
        <h1 className="mt-3 font-display text-2xl tracking-tight sm:text-3xl">
          {saved.length === 1 ? 'Saved to your notebook' : `${saved.length} words saved`}
        </h1>
        <ul className="mt-5 space-y-4">
          {saved.map((word) => (
            <li key={word.id}>
              <Link
                to={paths.word(word.id)}
                className="font-display text-xl text-grape underline decoration-grape/30 underline-offset-4 hover:decoration-grape"
              >
                {word.term}
              </Link>
              <p className="mt-1 text-ink/80">{word.meaning}</p>
              {word.example && <p className="mt-1 text-ink-soft italic">{word.example}</p>}
            </li>
          ))}
        </ul>
        <div className="mt-7 flex flex-wrap gap-3">
          {sourceUrl && (
            <a href={sourceUrl} rel="noopener noreferrer" className={`${primaryButton} min-h-11`}>
              Back to the article
            </a>
          )}
          <Link to={paths.notebook} className={`${quietButton} min-h-11`}>
            Go to your words
          </Link>
        </div>
      </NotePaper>
    </div>
  )
}

/** "example.com" for "https://www.example.com/a/b". */
function hostOf(address: string): string {
  return new URL(address).hostname.replace(/^www\./, '')
}
