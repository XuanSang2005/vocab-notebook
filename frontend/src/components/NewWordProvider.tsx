import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { topicsApi } from '../api/topics.ts'
import { useLoad } from '../api/useLoad.ts'
import type { Word } from '../types/word.ts'
import {
  NewWordContext,
  type NewWordApi,
  type NewWordInitial,
  type OpenNewWordOptions,
} from './newWord.ts'
import { NewWordDialog } from './NewWordDialog.tsx'

interface NewWordProviderProps {
  children: ReactNode
  /** The topic of the page being shown, if it is a topic's page: where a new word starts. */
  pageTopicId?: string | null
}

/**
 * Holds the app's one "New word" pop-up. Anything under it can open it (`useNewWord`) and hear
 * about the words saved from it (`useWordSaved`), so a page can show a new word without being
 * drawn again.
 */
export function NewWordProvider({ children, pageTopicId = null }: NewWordProviderProps) {
  const { pathname } = useLocation()

  // The address the pop-up was opened on. Following a link from inside it (to a word it
  // already has) leaves that address, which closes the pop-up.
  const [openedOn, setOpenedOn] = useState<string | null>(null)
  const [topicId, setTopicId] = useState<string | null>(null)
  // What the form starts with, given by the latest opening, and a count of the openings that
  // gave one: each of those gets a fresh form.
  const [initial, setInitial] = useState<NewWordInitial | undefined>(undefined)
  const [freshForms, setFreshForms] = useState(0)
  // Told when the opening that gave it is closed.
  const closeListener = useRef<(() => void) | null>(null)
  // The pop-up is first drawn when it first opens, so a page that never adds a word does not
  // load the topics for it.
  const [used, setUsed] = useState(false)

  const openNewWord = useCallback(
    (options?: OpenNewWordOptions) => {
      setUsed(true)
      setTopicId(options?.topicId !== undefined ? options.topicId : pageTopicId)
      setInitial(options?.initial)
      if (options?.initial) setFreshForms((count) => count + 1)
      closeListener.current = options?.onClose ?? null
      setOpenedOn(pathname)
    },
    [pathname, pageTopicId],
  )

  const listeners = useRef(new Set<(word: Word) => void>())
  const subscribe = useCallback((listener: (word: Word) => void) => {
    listeners.current.add(listener)
    return () => {
      listeners.current.delete(listener)
    }
  }, [])

  const api = useMemo<NewWordApi>(() => ({ openNewWord, subscribe }), [openNewWord, subscribe])

  return (
    <NewWordContext value={api}>
      {children}
      {used && (
        <ShellNewWord
          // A pop-up opened for another topic must not keep that topic's choice, and one
          // opened with values to start from must not keep what was typed before.
          key={`${topicId ?? 'none'}:${freshForms}`}
          open={openedOn === pathname}
          onClose={() => {
            setOpenedOn(null)
            const listener = closeListener.current
            closeListener.current = null
            listener?.()
          }}
          onSaved={(word) => {
            for (const listener of listeners.current) listener(word)
          }}
          topicId={topicId}
          initial={initial}
        />
      )}
    </NewWordContext>
  )
}

interface ShellNewWordProps {
  open: boolean
  onClose: () => void
  onSaved: (word: Word) => void
  topicId: string | null
  initial?: NewWordInitial
}

/** The "New word" pop-up, with the topics it offers. */
function ShellNewWord({ open, onClose, onSaved, topicId, initial }: ShellNewWordProps) {
  // If the topics cannot be loaded the form still works, without the "Topic" field.
  const { data: topics, reload } = useLoad('topics', () => topicsApi.list())

  // Topics may have been added or renamed since the last time: ask again on every opening
  // after the first (the first one has just loaded them).
  const opened = useRef(false)
  useEffect(() => {
    if (!open) return
    if (opened.current) reload()
    opened.current = true
  }, [open, reload])

  return (
    <NewWordDialog
      open={open}
      onClose={onClose}
      onSaved={onSaved}
      topics={topics ?? []}
      topicId={topicId}
      initial={initial}
    />
  )
}
