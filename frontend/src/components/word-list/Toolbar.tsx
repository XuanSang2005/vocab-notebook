import { useState, type RefObject } from 'react'
import { MASTERY_LABELS, MASTERY_LEVELS, type MasteryLevel } from '../../types/mastery.ts'
import { field } from '../styles.ts'
import { countLabel, type Filters, type SortOrder, type TagCount } from './filters.ts'
import { DotsGlyph } from './MasteryDots.tsx'

interface ToolbarProps {
  filters: Filters
  /** Every tag in the notebook with its number of words. */
  tagCounts: TagCount[]
  /** How many words the notebook holds, shown on the "All" chip. */
  totalWords: number
  onQueryChange: (query: string) => void
  onTagChange: (tag: string | null) => void
  /**
   * How many words are at each mastery level. Left out (not loaded yet, or failed to load),
   * the level filter is not shown.
   */
  masteryCounts?: Record<MasteryLevel, number>
  onMasteryChange: (mastery: MasteryLevel | null) => void
  /** Lets the page move the keyboard focus to the search box. */
  searchInputRef: RefObject<HTMLInputElement | null>
}

/**
 * The controls above the list: the search box alone on the first row, the tag chips under it,
 * then the mastery levels. The sort order sits lower down, beside the count of words shown
 * (see WordList).
 */
export function Toolbar({
  filters,
  tagCounts,
  totalWords,
  onQueryChange,
  onTagChange,
  masteryCounts,
  onMasteryChange,
  searchInputRef,
}: ToolbarProps) {
  return (
    <div className="flex flex-col gap-4">
      <SearchBox query={filters.query} onChange={onQueryChange} inputRef={searchInputRef} />
      {/* On a wide screen the tags and the levels share one row, the levels on the right; on
          anything narrower the tags would get too little room, so each gets a row of its own. */}
      <div className="flex flex-col gap-4 empty:hidden lg:flex-row lg:items-start lg:gap-3">
        {/* With no tags at all, a lone "All" chip would filter nothing, so it is left out. */}
        {tagCounts.length > 0 && (
          <TagChips
            activeTag={filters.tag}
            tagCounts={tagCounts}
            totalWords={totalWords}
            onChange={onTagChange}
          />
        )}
        {masteryCounts && (
          <MasteryFilter
            activeLevel={filters.mastery}
            counts={masteryCounts}
            totalWords={totalWords}
            onChange={onMasteryChange}
          />
        )}
      </div>
    </div>
  )
}

interface SearchBoxProps {
  /** The search text in the URL. */
  query: string
  onChange: (query: string) => void
  inputRef: RefObject<HTMLInputElement | null>
  /** What the box searches, for screen readers. */
  label?: string
  /** Faint text shown while the box is empty. */
  placeholder?: string
  /** Width and position, as classes. A short box on the left unless told otherwise. */
  className?: string
}

/** The search box. What is typed goes to the URL, and the list follows the URL. */
export function SearchBox({
  query,
  onChange,
  inputRef,
  label = 'Search your words',
  placeholder = 'Search term, meaning or example',
  className = 'max-w-md',
}: SearchBoxProps) {
  // The input shows `text`, its own copy of the search text, and not the value from the URL.
  // React Router applies a URL change a moment after the keystroke (inside a transition). An
  // input that waits for that loses the caret position and breaks typing with an input method
  // such as Vietnamese Telex.
  const [text, setText] = useState(query)

  // When the URL changes for any other reason (Back, "Clear filters", a link), copy the new
  // value into the input. Comparing with the last value seen is React's way to do this
  // without an effect: https://react.dev/learn/you-might-not-need-an-effect
  const [lastQuery, setLastQuery] = useState(query)
  if (query !== lastQuery) {
    setLastQuery(query)
    setText(query)
  }

  function change(nextText: string) {
    setText(nextText)
    onChange(nextText)
  }

  function clear() {
    change('')
    // The clear button disappears, so hand the focus back to the input.
    inputRef.current?.focus()
  }

  return (
    <div role="search" className={`relative w-full ${className}`}>
      <label htmlFor="word-search" className="sr-only">
        {label}
      </label>
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 fill-none stroke-ink-soft stroke-[1.75]"
      >
        <circle cx="9" cy="9" r="6" />
        <path d="m13.5 13.5 4 4" strokeLinecap="round" />
      </svg>
      <input
        ref={inputRef}
        id="word-search"
        type="search"
        value={text}
        onChange={(event) => change(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        // The browser's own clear button is hidden; ours below works in every browser.
        className={`${field} pr-12 pl-11 [&::-webkit-search-cancel-button]:appearance-none`}
      />
      {text !== '' && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-2xl text-ink-soft transition-colors duration-200 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-grape"
        >
          <svg aria-hidden viewBox="0 0 20 20" className="size-5 fill-none stroke-current stroke-2">
            <path d="m5 5 10 10M15 5 5 15" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  )
}

const SORT_OPTIONS: { value: SortOrder; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'az', label: 'A–Z' },
]

interface SortToggleProps {
  sort: SortOrder
  onChange: (sort: SortOrder) => void
}

export function SortToggle({ sort, onChange }: SortToggleProps) {
  return (
    <div
      role="group"
      aria-label="Sort"
      className="inline-flex self-start rounded-full bg-white p-0.5 ring-1 ring-ink/15 sm:self-auto"
    >
      {SORT_OPTIONS.map((option) => {
        const selected = option.value === sort
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`min-h-11 rounded-full px-4 text-sm font-medium transition-[background-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${
              selected ? 'bg-lilac text-ink' : 'text-ink-soft hover:text-ink'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

interface TagChipsProps {
  activeTag: string | null
  tagCounts: TagCount[]
  totalWords: number
  onChange: (tag: string | null) => void
}

function TagChips({ activeTag, tagCounts, totalWords, onChange }: TagChipsProps) {
  return (
    // On phones the chips sit in one row that scrolls sideways, so a notebook with many tags does
    // not push the words off the first screen; on tablets they wrap. On a wide screen they share
    // a row with the levels: one line that takes the room the levels leave, scrolls sideways and
    // fades out at its right edge. The padding keeps the selected chip's shadow and the focus
    // ring from being cut off where the row scrolls. `relative` keeps the chips'
    // hidden screen-reader text inside the row; without it that text would widen the whole page.
    <div
      role="group"
      aria-label="Filter by tag"
      className="relative -mx-4 -mb-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pt-1 pb-5 sm:mx-0 sm:mb-0 sm:flex-wrap sm:overflow-visible sm:p-0 lg:-mb-4 lg:-ml-1 lg:min-w-0 lg:flex-1 lg:flex-nowrap lg:overflow-x-auto lg:[mask-image:linear-gradient(to_right,black_calc(100%-1.25rem),transparent)] lg:pt-1 lg:pr-5 lg:pb-5 lg:pl-1 [&>*]:shrink-0"
    >
      <FilterChip
        label="All"
        count={totalWords}
        selected={activeTag === null}
        onClick={() => onChange(null)}
      />
      {tagCounts.map(({ tag, count }) => (
        <FilterChip
          key={tag}
          label={`#${tag}`}
          count={count}
          selected={activeTag === tag}
          // Pressing the active tag again switches it off, like any toggle button.
          onClick={() => onChange(activeTag === tag ? null : tag)}
        />
      ))}
    </div>
  )
}

interface FilterChipProps {
  label: string
  count: number
  selected: boolean
  onClick: () => void
}

function FilterChip({ label, count, selected, onClick }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 transition-[background-color,color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${
        selected
          ? 'bg-grape text-white shadow-[0_10px_24px_-10px_rgba(109,92,232,0.7)]'
          : 'bg-white text-ink ring-1 ring-ink/10 hover:ring-grape/50'
      }`}
    >
      <span className="truncate">{label}</span>
      {/* Sighted users see "3"; a screen reader reads "3 words". The space is not drawn (the
          chip is a flex row); it keeps the two parts apart when the chip is read aloud. */}{' '}
      <span className={`text-sm ${selected ? '' : 'text-ink-soft'}`}>
        <span aria-hidden>{count}</span>
        <span className="sr-only">{countLabel(count)}</span>
      </span>
    </button>
  )
}

interface MasteryFilterProps {
  activeLevel: MasteryLevel | null
  counts: Record<MasteryLevel, number>
  totalWords: number
  onChange: (mastery: MasteryLevel | null) => void
}

/**
 * One button per mastery level, each with its dots and its number of words, in a quiet
 * segmented bar so it does not compete with the tag chips. "Any level" shows every word.
 */
function MasteryFilter({ activeLevel, counts, totalWords, onChange }: MasteryFilterProps) {
  const options: { level: MasteryLevel | null; label: string; count: number }[] = [
    { level: null, label: 'Any level', count: totalWords },
    ...MASTERY_LEVELS.map((level) => ({
      level,
      label: MASTERY_LABELS[level],
      count: counts[level],
    })),
  ]

  return (
    // Like the tag chips, one row that scrolls sideways on a phone. Beside the tags, on a wide
    // screen, it keeps its full width and lines up with the chips (which sit 0.25rem down).
    <div className="relative -mx-4 -mb-4 flex [scrollbar-width:none] overflow-x-auto px-4 pt-1 pb-5 sm:mx-0 sm:mb-0 sm:p-0 lg:shrink-0 lg:pt-1">
      <div
        role="group"
        aria-label="Filter by how well you know them"
        className="inline-flex shrink-0 rounded-full bg-white p-0.5 ring-1 ring-ink/15"
      >
        {options.map(({ level, label, count }) => {
          const selected = level === activeLevel
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              // Pressing the active level again switches it off, like a tag chip.
              onClick={() => onChange(selected ? null : level)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-[background-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape lg:px-3 ${
                selected ? 'bg-lilac text-ink' : 'text-ink-soft hover:text-ink'
              }`}
            >
              {level !== null && <DotsGlyph level={level} />}
              <span>{label}</span>{' '}
              <span className="font-normal text-ink-soft">
                <span aria-hidden>{count}</span>
                <span className="sr-only">{countLabel(count)}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
