import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { libraryApi } from '../../api/library.ts'
import { useLoad } from '../../api/useLoad.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { SearchBox } from '../../components/word-list/Toolbar.tsx'
import { useFilters } from '../../components/word-list/useFilters.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import type { LibraryListing } from '../../types/library.ts'
import { LibraryCard } from './LibraryCard.tsx'

/** The shelf: one column on a phone, up to four on a wide screen. */
const shelf = 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'

/** "1 topic", "3 topics". */
const topicsLabel = (count: number) => (count === 1 ? '1 topic' : `${count} topics`)

/** The shared topics that have `query` in their name, description, sharer or shown words. */
function searchTopics(topics: LibraryListing[], query: string): LibraryListing[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return topics

  return topics.filter((topic) =>
    [topic.name, topic.description ?? '', topic.sharedBy ?? '', ...topic.preview]
      .join('\n')
      .toLowerCase()
      .includes(needle),
  )
}

/**
 * The library, at /app/library: every topic someone has shared, as a shelf of cards, newest
 * first. Anyone can read them; a topic is shared from its own page in the notebook.
 */
export function LibraryPage() {
  usePageTitle('Library')
  const { data: topics, error, reload } = useLoad('library', () => libraryApi.list())
  // The search text lives in the URL (`?q=`), so a link to a search can be passed on.
  const { filters, setQuery } = useFilters()
  const searchInput = useRef<HTMLInputElement>(null)
  const query = filters.query.trim()

  // Exactly one of these is drawn under the search box; `status` says the same in a few words.
  let content: ReactNode
  let status = ''

  if (error) {
    content = (
      <FailedState title="The library did not load" message={error.message} onRetry={reload} />
    )
  } else if (topics === undefined) {
    content = <LoadingShelf />
    status = 'Loading the library…'
  } else if (topics.length === 0) {
    content = <EmptyLibrary />
    status = 'Nothing has been shared yet.'
  } else {
    const shown = searchTopics(topics, query)
    status =
      query === ''
        ? `${topicsLabel(topics.length)}, newest first`
        : `${shown.length} of ${topicsLabel(topics.length)} ${shown.length === 1 ? 'matches' : 'match'} “${query}”`
    content =
      shown.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
          <h2 className="font-display text-2xl tracking-tight">No topics match</h2>
          <p className="mt-2 wrap-anywhere text-ink-soft">
            Nothing in the library matches “{query}”.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              // The button disappears with the message, so give the focus a new home.
              searchInput.current?.focus()
            }}
            className={`${quietButton} mt-6 min-h-11`}
          >
            Show all topics
          </button>
        </section>
      ) : (
        <ul className={shelf}>
          {shown.map((topic) => (
            <li key={topic.id}>
              <LibraryCard topic={topic} />
            </li>
          ))}
        </ul>
      )
  }

  const hasTopics = !error && topics !== undefined && topics.length > 0

  return (
    <div className="flex flex-col gap-8">
      <header className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
        <p className="-rotate-2 font-hand text-2xl leading-none text-grape">from other learners</p>
        <h1 className="mt-2 font-display text-4xl leading-[1.05] font-[380] tracking-[-0.03em] sm:text-5xl">
          Library
        </h1>
        <p className="mt-3 text-balance text-ink-soft">
          Topics that learners have shared for everyone. Open one to read its words.
        </p>

        {hasTopics && (
          <SearchBox
            query={filters.query}
            onChange={setQuery}
            inputRef={searchInput}
            label="Search the library"
            placeholder="Search topics, words or people"
            className="mt-6 max-w-2xl text-left"
          />
        )}
      </header>

      <div className="flex flex-col gap-4">
        <p
          role="status"
          aria-live="polite"
          className={hasTopics ? 'text-sm text-ink-soft' : 'sr-only'}
        >
          {status}
        </p>
        {content}
      </div>
    </div>
  )
}

/** Shown while the library loads: the outlines of a few cards. Hidden from screen readers. */
function LoadingShelf() {
  return (
    <ul aria-hidden className={shelf}>
      {[0, 1, 2, 3].map((card) => (
        <li key={card}>
          <NotePaper className="pt-5 pr-5 pb-4 ring-1 ring-ink/5 *:min-h-44 sm:*:min-h-48">
            <div className="h-7 w-2/3 animate-pulse rounded-full bg-ink/10" />
            <div className="mt-3 h-4 w-20 animate-pulse rounded-full bg-ink/10" />
            <div className="mt-6 h-4 w-full animate-pulse rounded-full bg-ink/10" />
            <div className="mt-2 h-4 w-4/5 animate-pulse rounded-full bg-ink/10" />
          </NotePaper>
        </li>
      ))}
    </ul>
  )
}

/** Shown when nobody has shared anything: says how a topic gets here. */
function EmptyLibrary() {
  return (
    <NotePaper
      size="page"
      tone="bg-lilac"
      className="mx-auto w-full max-w-2xl py-10 pr-6 shadow-[0_24px_44px_-28px_rgba(109,92,232,0.5)] sm:py-14 sm:pr-12"
    >
      <p className="origin-left -rotate-2 font-hand text-3xl text-grape">an empty shelf</p>
      <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
        Nothing has been shared yet
      </h2>
      <p className="mt-3 max-w-md text-ink/80">
        Be the first. Open one of your topics and choose “Share to library”; everyone can then read
        its words here.
      </p>
      <Link to={paths.notebook} className={`${primaryButton} mt-6 min-h-11`}>
        Go to your topics
      </Link>
    </NotePaper>
  )
}
