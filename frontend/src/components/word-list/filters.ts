import type { Word } from '../../types/word.ts'

/** How the list is ordered. `newest` is the default. */
export type SortOrder = 'newest' | 'az'

/** What the user has chosen to see. Kept in the URL by `useFilters`. */
export interface Filters {
  /** Search text exactly as typed. Empty means no search. */
  query: string
  /** The one active tag, or null for "All". */
  tag: string | null
  sort: SortOrder
}

/** A tag with the number of words that carry it. */
export interface TagCount {
  tag: string
  count: number
}

/** True when a search or a tag is narrowing the list. Sorting does not count. */
export function isFiltering(filters: Filters): boolean {
  return filters.query.trim() !== '' || filters.tag !== null
}

/** The words that match both the search text and the active tag, in their original order. */
export function filterWords(words: Word[], filters: Filters): Word[] {
  const needle = filters.query.trim().toLowerCase()

  return words.filter((word) => {
    if (filters.tag !== null && !word.tags.includes(filters.tag)) return false
    if (needle === '') return true

    // The search looks at everything the user wrote about the word, ignoring case.
    const haystack = [word.term, word.meaning, word.example ?? '', word.notes ?? '']
      .join('\n')
      .toLowerCase()
    return haystack.includes(needle)
  })
}

/** A sorted copy of the words. */
export function sortWords(words: Word[], sort: SortOrder): Word[] {
  // The API already returns the newest word first, so that order is kept as it is.
  if (sort === 'newest') return words

  // `sensitivity: 'base'` puts "apple" and "Apple" together instead of all capitals first.
  return words.toSorted((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }))
}

/**
 * Every tag used by the words, with how many words carry it, in alphabetical order.
 * `activeTag` is always included, with a count of 0 when no word has it, so the chip for the
 * current filter stays on screen (for example after opening an old `/app?tag=...` link).
 */
export function countTags(words: Word[], activeTag: string | null): TagCount[] {
  const counts = new Map<string, number>()
  if (activeTag !== null) counts.set(activeTag, 0)

  for (const word of words) {
    for (const tag of word.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }

  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .toSorted((a, b) => a.tag.localeCompare(b.tag))
}

/** "1 word", "12 words". */
export function countLabel(count: number): string {
  return `${count} ${count === 1 ? 'word' : 'words'}`
}
