import { useSearchParams } from 'react-router'
import { MASTERY_LEVELS, type MasteryLevel } from '../../types/mastery.ts'
import type { Filters, SortOrder } from './filters.ts'

/** The mastery level in the URL, or null when there is none or it is not a level. */
function parseMastery(value: string | null): MasteryLevel | null {
  const level = value?.toLowerCase()
  return MASTERY_LEVELS.find((candidate) => candidate === level) ?? null
}

/**
 * The search text, tag, mastery level and sort order, kept in the URL query string as `q`,
 * `tag`, `mastery` and `sort`.
 *
 * Keeping them in the URL (and not in component state) means a link such as `/app?tag=travel`
 * opens the notebook already filtered, and coming back from a word shows the same view again.
 * A value that is the default is left out, so the plain notebook stays at `/app`.
 */
export function useFilters() {
  const [searchParams, setSearchParams] = useSearchParams()

  const filters: Filters = {
    query: searchParams.get('q') ?? '',
    // Tags are stored in lower case, so a hand-typed `?tag=Travel` still works.
    tag: searchParams.get('tag')?.toLowerCase() || null,
    mastery: parseMastery(searchParams.get('mastery')),
    sort: searchParams.get('sort') === 'az' ? 'az' : 'newest',
  }

  /** Puts the filters in the URL. `replace` swaps the current history entry instead of adding one. */
  function write(next: Filters, options: { replace: boolean }) {
    setSearchParams((current) => {
      // Start from the current parameters so any that are not ours stay in the URL.
      const params = new URLSearchParams(current)
      params.delete('q')
      params.delete('tag')
      params.delete('mastery')
      params.delete('sort')
      if (next.query !== '') params.set('q', next.query)
      if (next.tag !== null) params.set('tag', next.tag)
      if (next.mastery !== null) params.set('mastery', next.mastery)
      if (next.sort !== 'newest') params.set('sort', next.sort)
      return params
    }, options)
  }

  return {
    filters,
    /** Called on every keystroke, so it replaces: Back should not undo one letter at a time. */
    setQuery: (query: string) => write({ ...filters, query }, { replace: true }),
    /** Adds a history entry, so Back returns to the tag that was shown before. */
    setTag: (tag: string | null) => write({ ...filters, tag }, { replace: false }),
    /** Adds a history entry, like `setTag`. */
    setMastery: (mastery: MasteryLevel | null) =>
      write({ ...filters, mastery }, { replace: false }),
    setSort: (sort: SortOrder) => write({ ...filters, sort }, { replace: true }),
    /** Removes the search, the tag and the level. The sort order is a preference, so it stays. */
    clearFilters: () =>
      write({ ...filters, query: '', tag: null, mastery: null }, { replace: false }),
  }
}
