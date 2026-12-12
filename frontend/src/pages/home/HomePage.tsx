import { useRef, type ReactNode } from 'react'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import {
  countLabel,
  countTags,
  filterWords,
  isFiltering,
  sortWords,
  type Filters,
} from './filters.ts'
import { EmptyNotebook, FailedState, LoadingState, NoMatches } from './States.tsx'
import { Toolbar } from './Toolbar.tsx'
import { useFilters } from './useFilters.ts'
import { WordCard, WordGrid } from './WordCard.tsx'

/** The line under the toolbar, for example "3 of 12 words, newest first". */
function describeResults(shown: number, total: number, filters: Filters): string {
  const order = filters.sort === 'az' ? 'A to Z' : 'newest first'
  const amount = isFiltering(filters) ? `${shown} of ${countLabel(total)}` : countLabel(total)
  return `${amount}, ${order}`
}

/**
 * The notebook, shown at /app: every word the user has noted, as cards that can be searched,
 * filtered by tag and sorted. The search, tag and sort order live in the URL (see `useFilters`).
 */
export function HomePage() {
  usePageTitle('Your words')
  const { data: words, error, reload } = useLoad('words', () => wordsApi.list())
  const { filters, setQuery, setTag, setSort, clearFilters } = useFilters()
  const searchInput = useRef<HTMLInputElement>(null)

  const hasWords = words !== undefined && words.length > 0
  const shownWords = hasWords ? sortWords(filterWords(words, filters), filters.sort) : []

  function clearFiltersAndFocusSearch() {
    clearFilters()
    // The "Clear filters" button disappears with the message, so give the focus a new home.
    searchInput.current?.focus()
  }

  // Exactly one of these is drawn below the heading. `status` says the same thing in a few
  // words; screen readers announce it whenever it changes.
  let content: ReactNode
  let status: string
  if (error) {
    content = <FailedState message={error.message} onRetry={reload} />
    status = '' // The failure message announces itself (role="alert").
  } else if (words === undefined) {
    content = <LoadingState />
    status = 'Loading your words…'
  } else if (words.length === 0) {
    content = <EmptyNotebook />
    status = 'Your notebook is empty.'
  } else {
    status = describeResults(shownWords.length, words.length, filters)
    content =
      shownWords.length === 0 ? (
        <NoMatches filters={filters} onClear={clearFiltersAndFocusSearch} />
      ) : (
        <WordGrid>
          {shownWords.map((word) => (
            <li key={word.id}>
              <WordCard word={word} />
            </li>
          ))}
        </WordGrid>
      )
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Your words</h1>
        {hasWords && (
          <p className="font-hand text-2xl text-grape sm:text-3xl">
            {countLabel(words.length)} so far
          </p>
        )}
      </header>

      {hasWords && (
        <Toolbar
          filters={filters}
          tagCounts={countTags(words, filters.tag)}
          totalWords={words.length}
          onQueryChange={setQuery}
          onTagChange={setTag}
          onSortChange={setSort}
          searchInputRef={searchInput}
        />
      )}

      {/* Always in the page (a live region must exist before its text changes), but only
          worth showing to sighted users once there is a list to describe. */}
      <p
        role="status"
        aria-live="polite"
        className={hasWords ? '-mb-2 text-sm text-ink-soft' : 'sr-only'}
      >
        {status}
      </p>

      {content}
    </div>
  )
}
