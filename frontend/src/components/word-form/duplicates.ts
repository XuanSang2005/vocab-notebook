import { normaliseTerm } from '@inkling/shared'
import { useState } from 'react'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import type { Word } from '../../types/word.ts'

/**
 * A term as it is compared: no difference of case, of spacing, or of how accents are stored.
 * The server compares the same way (an import, a copy from the library), with this function.
 */
export { normaliseTerm }

/**
 * The word in `words` with the same term as `term`, apart from case and spacing, or null.
 * `selfId` is the word being edited: it does not count as a copy of itself.
 */
export function findDuplicate(term: string, words: Word[], selfId?: string): Word | null {
  const wanted = normaliseTerm(term)
  if (wanted === '') return null
  return words.find((word) => word.id !== selfId && normaliseTerm(word.term) === wanted) ?? null
}

/**
 * The saved word that already has the term being typed, for the "You already have" warning.
 *
 * The notebook's words are fetched the first time the term field has text in it, so a form
 * that is never typed in (a closed pop-up) costs no request. Words saved from this form are
 * added with `remember`, so the next word typed is checked against them too. If the words
 * cannot be loaded there is simply no warning: it must never stand in the way of saving.
 */
export function useDuplicate(term: string, selfId?: string) {
  const [wanted, setWanted] = useState(false)
  const [remembered, setRemembered] = useState<Word[]>([])
  if (!wanted && term.trim() !== '') setWanted(true)

  // `async` turns any failure of the call into a rejected promise, which `useLoad` handles.
  const { data } = useLoad(wanted ? 'words' : 'idle', async () =>
    wanted ? await wordsApi.list() : [],
  )
  // A list that did not come back as one (for example a stubbed call in a test) counts as empty.
  const words = Array.isArray(data) ? data : []

  return {
    duplicate: findDuplicate(term, [...remembered, ...words], selfId),
    remember: (word: Word) => setRemembered((current) => [word, ...current]),
  }
}
