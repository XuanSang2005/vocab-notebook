import { Link, useParams } from 'react-router'
import { libraryApi } from '../../api/library.ts'
import { useLoad } from '../../api/useLoad.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { SpeakButton } from '../../components/SpeakButton.tsx'
import { primaryButton } from '../../components/styles.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { wordColumns, WordRows } from '../../components/word-list/WordRow.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import type { LibraryWord } from '../../types/library.ts'
import { TOPIC_TONES } from '../../types/topic.ts'
import { sharedByLabel, shortDate } from './byline.ts'

/**
 * One shared topic, at /app/library/:id: what it is about and who shared it on a coloured
 * band, then all its words. Reading only: nothing here can be changed.
 */
export function LibraryTopicPage() {
  const { id = '' } = useParams()
  const { data: topic, error, reload } = useLoad(`library/${id}`, () => libraryApi.get(id))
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
      </NotePaper>

      {topic.words.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
          <h2 className="font-display text-2xl tracking-tight">No words in this topic right now</h2>
          <p className="mt-2 text-ink-soft">Its words were moved or deleted after it was shared.</p>
        </section>
      ) : (
        <WordRows>
          {topic.words.map((word) => (
            <SharedWordRow key={word.id} word={word} />
          ))}
        </WordRows>
      )}
    </div>
  )
}

/**
 * One word of a shared topic, in the same three columns as a word in the notebook. Unlike
 * there, the row is not a link and nothing is cut short: this is the only place the reader
 * sees the word, so the whole meaning and example are written out.
 */
function SharedWordRow({ word }: { word: LibraryWord }) {
  return (
    <li className={`flex flex-col gap-y-1 px-5 py-3.5 md:items-baseline md:py-4 ${wordColumns}`}>
      <div className="min-w-0">
        <div className="flex items-start gap-1">
          <h2 className="min-w-0 font-display text-lg leading-snug tracking-tight wrap-anywhere">
            {word.term}
          </h2>
          <SpeakButton text={word.term} className="-my-0.5" />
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
