import { useState } from 'react'
import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { findDuplicate } from '../../components/word-form/duplicates.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'

/**
 * The reader's own words and topics, for a shared topic's page: which shared words they
 * already have ("In your notebook"), and which topics a word can be added to.
 *
 * Nothing is loaded for someone who is not signed in. If the words cannot be loaded, every
 * word simply looks new: the server still refuses a term the reader has (409), so a failed
 * load must not stand in the way of adding.
 */
export function useMyNotebook(signedIn: boolean) {
  // `async` turns any failure of a call into a rejected promise, which `useLoad` handles.
  const words = useLoad(signedIn ? 'library/my-words' : 'idle', async () =>
    signedIn ? await wordsApi.list() : [],
  )
  const topics = useLoad(signedIn ? 'library/my-topics' : 'idle', async () =>
    signedIn ? await topicsApi.list() : [],
  )
  /** Words added from this page, known before the list is loaded again. */
  const [added, setAdded] = useState<Word[]>([])
  const allWords = [...added, ...(words.data ?? [])]

  return {
    /** True once the reader's words have loaded, so "already in the notebook" can be trusted. */
    wordsLoaded: words.data !== undefined,
    /** The reader's topics, A to Z; empty until they load. */
    topics: topics.data ?? ([] as Topic[]),
    /** The reader's word with the same term (apart from case and spacing), or null. */
    find: (term: string) => findDuplicate(term, allWords),
    /** Counts a word just added from this page as part of the notebook. */
    remember: (word: Word) => setAdded((current) => [word, ...current]),
    /** Loads the words and topics again, after a whole topic was copied in. */
    reload: () => {
      words.reload()
      topics.reload()
    },
  }
}

/** What `useMyNotebook` gives. */
export type MyNotebook = ReturnType<typeof useMyNotebook>
