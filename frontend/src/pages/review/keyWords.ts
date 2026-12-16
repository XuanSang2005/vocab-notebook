import { KEY_WORDS_AT_ONCE, pickKeyWords } from '../../api/keyWords.ts'
import type { Word } from '../../types/word.ts'

/**
 * Key words filled in lazily: when the app opens, Penny picks the key words of the phrases
 * about to be reviewed that have none (see PrepareReview), so their gaps ask only for the part
 * that matters, without the learner doing anything. The server saves them; the questions Penny
 * then writes use them.
 *
 * Each word is asked about at most once per tab, and a request on its way is shared: the app
 * opening twice (React's strict mode, a remount) must not ask twice. A word Penny gave no
 * usable key words for keeps asking for its whole term until the next visit.
 */

/** Word id → the request that asked about it, settled with the key words saved (or null). */
const asked = new Map<string, Promise<string | null>>()

/** True for a term of more than one word: a single word is its own key word. */
function isPhrase(term: string): boolean {
  return term.trim().includes(' ')
}

/**
 * Has Penny pick key words for the phrases of `words` that have none, the first 30, and
 * resolves once she has (or could not): word id → the key words saved. Never rejects.
 */
export async function fillKeyWords(words: readonly Word[]): Promise<Map<string, string>> {
  const missing = words.filter((word) => !word.focus && isPhrase(word.term))
  const fresh = missing.filter((word) => !asked.has(word.id)).slice(0, KEY_WORDS_AT_ONCE)

  if (fresh.length > 0) {
    const request = pickKeyWords(fresh.map((word) => word.id)).then(
      (picked) => new Map(picked.map(({ id, focus }) => [id, focus])),
      () => new Map<string, string>(),
    )
    for (const word of fresh)
      asked.set(
        word.id,
        request.then((picked) => picked.get(word.id) ?? null),
      )
  }

  const found = await Promise.all(
    missing.map(async (word) => [word.id, (await asked.get(word.id)) ?? null] as const),
  )
  return new Map(found.filter((entry): entry is readonly [string, string] => entry[1] !== null))
}

/** Forgets which words were asked about: after signing out, and between tests. */
export function forgetKeyWords(): void {
  asked.clear()
}
