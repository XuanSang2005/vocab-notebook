import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { libraryApi } from '../../api/library.ts'
import { useLoad } from '../../api/useLoad.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { SpeakButton } from '../../components/SpeakButton.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { wordColumns, WordRows } from '../../components/word-list/WordRow.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { useSession } from '../../hooks/useSession.ts'
import { paths } from '../../routes.ts'
import type { LibraryWord } from '../../types/library.ts'
import { TOPIC_TONES } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { AddTopicAction } from './AddTopicAction.tsx'
import { AddWordDialog } from './AddWordDialog.tsx'
import { sharedByLabel, shortDate } from './byline.ts'
import { useMyNotebook } from './useMyNotebook.ts'

/**
 * One shared topic, at /app/library/:id: what it is about and who shared it on a coloured
 * band, then all its words. Nothing here can be changed, but a signed-in reader can copy the
 * whole topic ("Add to my notebook") or one word ("Add") into their own notebook. Someone who
 * is not signed in is offered "Sign in to add" instead.
 */
export function LibraryTopicPage() {
  const { id = '' } = useParams()
  const { data: topic, error, reload } = useLoad(`library/${id}`, () => libraryApi.get(id))
  const signedIn = useSession() !== null
  const notebook = useMyNotebook(signedIn)
  /** The word whose "Add" pop-up is open, if any. */
  const [adding, setAdding] = useState<LibraryWord | null>(null)
  usePageTitle(topic ? `${topic.name} · Library` : 'Library')

  const backLink = (
    <Link
      to={paths.library}
      className="-mb-1 inline-flex min-h-11 items-center gap-2 self-start rounded-full pr-3 text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
    >
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="size-4 fill-none stroke-current stroke-[1.75]"
      >
        <path d="M13 8H3M7 4L3 8l4 4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Library
    </Link>
  )

  if (error) {
    return (
      <div className="flex flex-col gap-5">
        {backLink}
        {error.status === 404 ? (
          <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
            <h1 className="font-display text-3xl tracking-tight">
              This topic is not in the library
            </h1>
            <p className="mt-2 text-ink-soft">The person who shared it may have taken it back.</p>
            <Link to={paths.library} className={`${primaryButton} mt-6 min-h-11`}>
              Browse the library
            </Link>
          </section>
        ) : (
          <FailedState title="This topic did not load" message={error.message} onRetry={reload} />
        )}
      </div>
    )
  }

  if (topic === undefined) {
    return (
      <div className="flex flex-col gap-5">
        {backLink}
        <p role="status" className="sr-only">
          Loading the topic…
        </p>
        <div aria-hidden className="flex flex-col gap-5">
          <div className="h-44 animate-pulse rounded-[2rem] bg-ink/10" />
          <div className="h-64 animate-pulse rounded-3xl bg-ink/[0.06]" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {backLink}

      <NotePaper
        size="page"
        tone={TOPIC_TONES[topic.color]}
        className="py-6 pr-6 shadow-[0_24px_44px_-30px_rgba(109,92,232,0.5)] sm:py-8 sm:pr-8"
      >
        <p className="text-sm text-ink/70">Shared topic · {countLabel(topic.words.length)}</p>
        <h1 className="mt-1 font-display text-4xl leading-[1.05] font-[380] tracking-[-0.03em] wrap-anywhere sm:text-5xl">
          {topic.name}
        </h1>
        {topic.description && (
          <p className="mt-3 max-w-2xl text-lg leading-snug text-pretty wrap-anywhere text-ink/85">
            {topic.description}
          </p>
        )}
        <p className="mt-4 text-sm wrap-anywhere text-ink/70">
          {sharedByLabel(topic.sharedBy)} ·{' '}
          <time dateTime={topic.publishedAt}>{shortDate(topic.publishedAt)}</time>
        </p>
        <div className="mt-5 flex flex-col">
          <AddTopicAction topic={topic} notebook={signedIn ? notebook : null} />
        </div>
      </NotePaper>

      {topic.words.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
          <h2 className="font-display text-2xl tracking-tight">No words in this topic right now</h2>
          <p className="mt-2 text-ink-soft">Its words were moved or deleted after it was shared.</p>
        </section>
      ) : (
        <WordRows>
          {topic.words.map((word) => (
            <SharedWordRow
              key={word.id}
              word={word}
              signedIn={signedIn}
              mine={signedIn ? notebook.find(word.term) : null}
              onAdd={() => setAdding(word)}
            />
          ))}
        </WordRows>
      )}

      {signedIn && (
        <AddWordDialog
          sharedTopic={topic}
          word={adding}
          topics={notebook.topics}
          onClose={() => setAdding(null)}
          onAdded={notebook.remember}
        />
      )}
    </div>
  )
}

interface SharedWordRowProps {
  word: LibraryWord
  signedIn: boolean
  /** The reader's own word with the same term, or null when it is new to them. */
  mine: Word | null
  /** Opens the "Add" pop-up for this word. */
  onAdd: () => void
}

/**
 * One word of a shared topic, in the same three columns as a word in the notebook. Unlike
 * there, the row is not a link and nothing is cut short: this is the only place the reader
 * sees the word, so the whole meaning and example are written out.
 *
 * For a signed-in reader the term carries an "Add" button, or "In your notebook" (a link to
 * their own word) when they already have the term.
 */
function SharedWordRow({ word, signedIn, mine, onAdd }: SharedWordRowProps) {
  return (
    <li className={`flex flex-col gap-y-1 px-5 py-3.5 md:items-baseline md:py-4 ${wordColumns}`}>
      <div className="min-w-0">
        <div className="flex items-start gap-1">
          <h2 className="min-w-0 font-display text-lg leading-snug tracking-tight wrap-anywhere">
            {word.term}
          </h2>
          <SpeakButton text={word.term} className="-my-0.5" />
          {signedIn && <WordAction term={word.term} mine={mine} onAdd={onAdd} />}
        </div>
        {word.tags.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {word.tags.map((tag) => (
              <li key={tag} className="rounded-full bg-ink/5 px-2.5 py-0.5 text-xs text-ink-soft">
                #{tag}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="min-w-0 text-[0.95rem] wrap-anywhere text-ink/85">{word.meaning}</p>

      {/* A word without an example leaves its column empty, so the columns still line up. */}
      <p className="min-w-0 font-hand text-[1.35rem] leading-snug wrap-anywhere text-grape">
        {word.example}
      </p>
    </li>
  )
}

/** The "Add" button of a shared word, or "In your notebook" when the reader has the term. */
function WordAction({ term, mine, onAdd }: { term: string; mine: Word | null; onAdd: () => void }) {
  if (mine) {
    return (
      <Link
        to={paths.word(mine.id)}
        className="ml-auto inline-flex min-h-8 shrink-0 items-center gap-1 self-center rounded-full bg-mint/70 px-2.5 text-xs whitespace-nowrap text-ink/80 transition-colors duration-200 hover:bg-mint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 fill-none stroke-current stroke-2">
          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        In your notebook
      </Link>
    )
  }
  return (
    <button
      type="button"
      onClick={onAdd}
      aria-label={`Add “${term}” to my notebook`}
      className={`${quietButton} ml-auto min-h-8 shrink-0 self-center px-3 py-1 text-xs`}
    >
      <span aria-hidden className="text-sm leading-none">
        +
      </span>
      Add
    </button>
  )
}
