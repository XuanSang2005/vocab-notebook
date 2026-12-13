import { createContext, useContext, useEffect, useRef } from 'react'
import type { Word } from '../types/word.ts'

export interface OpenNewWordOptions {
  /**
   * The topic the new word starts in. Left out: the topic of the page the pop-up is opened on
   * (none outside a topic's page).
   */
  topicId?: string | null
  /**
   * What the form starts with, for example a word picked up on another site. Given, the
   * pop-up starts on a fresh form with these; left out, it keeps what was typed last time.
   */
  initial?: NewWordInitial
  /** Called when this opening of the pop-up is closed, after the saved word (if any) is heard. */
  onClose?: () => void
}

/** The fields the "New word" pop-up can start filled in. */
export interface NewWordInitial {
  term?: string
  example?: string
  notes?: string
}

/** What NewWordProvider shares with the pages under it. */
export interface NewWordApi {
  /** Opens the one "New word" pop-up of the app (the top bar's). */
  openNewWord: (options?: OpenNewWordOptions) => void
  /** Calls `listener` with every word saved from the pop-up. Returns the way to stop. */
  subscribe: (listener: (word: Word) => void) => () => void
}

/** Outside a NewWordProvider (a page drawn on its own, in a test) nothing opens or is heard. */
const NOBODY: NewWordApi = { openNewWord: () => {}, subscribe: () => () => {} }

export const NewWordContext = createContext<NewWordApi>(NOBODY)

/** The function that opens the app's "New word" pop-up. */
export function useNewWord(): NewWordApi['openNewWord'] {
  return useContext(NewWordContext).openNewWord
}

/**
 * Calls `onSaved` each time a word is saved from the "New word" pop-up, for example to load a
 * list again so the word shows up in it. The latest `onSaved` is always the one called.
 */
export function useWordSaved(onSaved: (word: Word) => void) {
  const { subscribe } = useContext(NewWordContext)
  const latest = useRef(onSaved)
  useEffect(() => {
    latest.current = onSaved
  })
  useEffect(() => subscribe((word) => latest.current(word)), [subscribe])
}
