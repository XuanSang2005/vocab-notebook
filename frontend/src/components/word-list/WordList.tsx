import { useRef, type ReactNode } from 'react'
import type { MasteryMap } from '../../types/mastery.ts'
import type { Word } from '../../types/word.ts'
import { primaryButton } from '../styles.ts'
import {
  countLabel,
  countTags,
  filterWords,
  isFiltering,
  sortWords,
  type Filters,
} from './filters.ts'
import { countMastery, masteryOf } from './mastery.ts'
import { NoMatches } from './States.tsx'
import { SortToggle, Toolbar } from './Toolbar.tsx'
import { useFilters } from './useFilters.ts'
import { WordRow, WordRows } from './WordRow.tsx'

/** The line under the toolbar, for example "3 of 12 words, newest first". */
function describeResults(shown: number, total: number, filters: Filters): string {
  const order = filters.sort === 'az' ? 'A to Z' : 'newest first'
  const amount = isFiltering(filters) ? `${shown} of ${countLabel(total)}` : countLabel(total)
  return `${amount}, ${order}`
}

interface WordListProps {
  /** The words to show, newest first: one topic's words. */
  words: Word[]
  /** Opens the "New word" pop-up. */
  onAdd: () => void
  /** What to draw when there are no words at all. */
  empty: ReactNode
  /**
   * How well each word is known (GET /api/reviews/mastery). While it is undefined (loading,
   * or failed to load) the list is shown without the level filter and the dots, and a level
   * in the URL is ignored.
   */
  mastery?: MasteryMap
}

/**
 * A set of words, one per row, that can be searched, filtered by tag and by mastery level, and
 * sorted, with the button that adds a word. The filters and sort order live in the URL (see
 * `useFilters`).
 */
export function WordList({ words, onAdd, empty, mastery }: WordListProps) {
  const { filters: wanted, setQuery, setTag, setMastery, setSort, clearFilters } = useFilters()
  const searchInput = useRef<HTMLInputElement>(null)

  // A level can only narrow the list once the levels are known.
  const filters: Filters = mastery ? wanted : { ...wanted, mastery: null }
  const hasWords = words.length > 0
  const shownWords = sortWords(filterWords(words, filters, mastery), filters.sort)

  function clearFiltersAndFocusSearch() {
    clearFilters()
    // The "Clear filters" button disappears with the message, so give the focus a new home.
    searchInput.current?.focus()
  }

  return (
    <div className="flex flex-col gap-6">
      {hasWords && (
        <Toolbar
          filters={filters}
          tagCounts={countTags(words, filters.tag)}
          totalWords={words.length}
          onQueryChange={setQuery}
          onTagChange={setTag}
          masteryCounts={mastery && countMastery(words, mastery)}
          onMasteryChange={setMastery}
          searchInputRef={searchInput}
        />
      )}

      <div className="-mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {/* Always in the page (a live region must exist before its text changes), but only
            worth showing to sighted users once there is a list to describe. */}
        <p
          role="status"
          aria-live="polite"
          className={hasWords ? 'text-sm text-ink-soft' : 'sr-only'}
        >
          {hasWords
            ? describeResults(shownWords.length, words.length, filters)
            : 'No words here yet.'}
        </p>
        {hasWords && (
          <div className="flex flex-wrap items-center gap-3">
            <SortToggle sort={filters.sort} onChange={setSort} />
            <button
              type="button"
              onClick={onAdd}
              className={`${primaryButton} min-h-11 px-4 py-2 text-sm`}
            >
              <span aria-hidden className="text-base leading-none">
                +
              </span>
              New word
            </button>
          </div>
        )}
      </div>

      {!hasWords ? (
        empty
      ) : shownWords.length === 0 ? (
        <NoMatches filters={filters} onClear={clearFiltersAndFocusSearch} />
      ) : (
        <WordRows>
          {shownWords.map((word) => (
            <WordRow key={word.id} word={word} mastery={mastery && masteryOf(mastery, word.id)} />
          ))}
        </WordRows>
      )}
    </div>
  )
}
