import { practiceQuestions, type WrittenKind, type WrittenQuestion } from '../../api/agent.ts'
import type { DueItem } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { aiKindsFor, levelOf } from './plan.ts'
import { isWrittenKind } from './quiz.ts'

/**
 * The questions Penny writes ahead of a review, so the review does not wait for her. The app
 * asks for them as soon as someone signed in opens it (see PrepareReview); the review page
 * then takes the ones that are ready, and waits for the ones still being written instead of
 * asking again.
 *
 * Kept for this tab only: in memory, and in sessionStorage so a reload keeps the written
 * ones. A question is tied to the text of its word when it was asked for: once the word is
 * edited, the question is ignored. A question is forgotten once it has been answered, so the
 * next review gets a new one.
 */

/** One question Penny was asked for. */
interface Entry {
  wordId: string
  kind: WrittenKind
  /** The word's text when the question was asked for. */
  fingerprint: string
  /** The question, once written. */
  question: WrittenQuestion | null
  /** Settles with the question, or null when Penny could not write it. */
  promise: Promise<WrittenQuestion | null>
}

/** How many questions one request asks for: few, so the first ones come back quickly. */
export const PREPARE_AT_ONCE = 4

const STORAGE_KEY = 'inkling:prepared-questions'

const entries = new Map<string, Entry>()
let restored = false

/** The key of one question: a word and a kind. */
function keyOf(wordId: string, kind: WrittenKind): string {
  return `${wordId}:${kind}`
}

/** The text of a word a question depends on. */
export function fingerprint(word: Word): string {
  return [word.term, word.meaning, word.example ?? '', word.partOfSpeech ?? ''].join('\n')
}

/** Brings back the questions written before a reload of this tab, once. */
function restore() {
  if (restored) return
  restored = true
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? '[]') as unknown
    if (!Array.isArray(saved)) return
    for (const item of saved as Array<Omit<Entry, 'promise'>>) {
      if (!item?.question || typeof item.fingerprint !== 'string') continue
      entries.set(keyOf(item.wordId, item.kind), {
        ...item,
        promise: Promise.resolve(item.question),
      })
    }
  } catch {
    // Storage can be blocked, or hold something else: start empty.
  }
}

/** Writes the written questions to sessionStorage. */
function save() {
  try {
    const written = [...entries.values()]
      .filter((entry) => entry.question !== null)
      .map(({ wordId, kind, fingerprint, question }) => ({ wordId, kind, fingerprint, question }))
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(written))
  } catch {
    // Storage can be blocked or full: the questions still live in memory.
  }
}

/**
 * Asks Penny for the questions about `items` that were not asked for yet (or were asked for
 * about an older text of the word), a few per request.
 */
export function prepare(items: ReadonlyArray<{ word: Word; kind: WrittenKind }>): void {
  restore()
  const missing = items.filter(({ word, kind }) => {
    const entry = entries.get(keyOf(word.id, kind))
    return !entry || entry.fingerprint !== fingerprint(word)
  })

  for (let start = 0; start < missing.length; start += PREPARE_AT_ONCE) {
    const chunk = missing.slice(start, start + PREPARE_AT_ONCE)
    const request = practiceQuestions(
      chunk.map(({ word, kind }) => ({ wordId: word.id, kind })),
    ).catch(() => null)

    for (const { word, kind } of chunk) {
      const key = keyOf(word.id, kind)
      const entry: Entry = {
        wordId: word.id,
        kind,
        fingerprint: fingerprint(word),
        question: null,
        promise: request.then((written) => {
          const question = written?.find((one) => one.wordId === word.id && one.kind === kind)
          // Replaced in the meantime (the word was edited, or everything was cleared).
          if (entries.get(key) !== entry) return question ?? null
          if (question) {
            entry.question = question
            save()
          } else {
            // Not written: forget it, so a later review can ask again.
            entries.delete(key)
          }
          return question ?? null
        }),
      }
      entries.set(key, entry)
    }
  }
}

/**
 * Has Penny write the questions of a review of `due` (as GET /api/reviews/due sends it): for
 * each word past `new`, a question of a kind its level may be asked, chosen as the review
 * chooses (see `aiKindsFor`). A word that already has a question, written or being written,
 * keeps it: the review page may have asked for it first.
 */
export function prepareFor(due: DueItem[]): void {
  const learned = due.flatMap(({ word, review }) => {
    const level = levelOf(review.state)
    return level === 'new' || preparedFor(word) ? [] : [{ word, level }]
  })
  prepare(
    aiKindsFor(learned).flatMap(({ word, kind }) => (isWrittenKind(kind) ? [{ word, kind }] : [])),
  )
}

/**
 * The question about `word` that Penny has written or is writing, if it was asked for about
 * the word's current text: its kind, and the question once it is written.
 */
export function preparedFor(
  word: Word,
): { kind: WrittenKind; question: WrittenQuestion | null } | null {
  restore()
  for (const entry of entries.values()) {
    if (entry.wordId === word.id && entry.fingerprint === fingerprint(word)) {
      return { kind: entry.kind, question: entry.question }
    }
  }
  return null
}

/**
 * The questions about `items`: those already written at once, those being written once they
 * are, and the others once Penny has written them. A question she could not write is left out.
 */
export async function written(
  items: ReadonlyArray<{ word: Word; kind: WrittenKind }>,
): Promise<WrittenQuestion[]> {
  prepare(items)
  const found = await Promise.all(
    items.map(({ word, kind }) => entries.get(keyOf(word.id, kind))?.promise ?? null),
  )
  return found.filter((question): question is WrittenQuestion => question !== null)
}

/** Forgets the question about a word, once it has been answered. */
export function forgetPrepared(wordId: string, kind: WrittenKind): void {
  if (entries.delete(keyOf(wordId, kind))) save()
}

/** Forgets every question: after signing out, and between tests. */
export function clearPrepared(): void {
  entries.clear()
  restored = true
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing was stored.
  }
}
