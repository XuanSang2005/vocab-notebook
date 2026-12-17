import { json, request } from './http.ts'

/** The most words one request may ask about (the server's limit). */
export const KEY_WORDS_AT_ONCE = 30

/** How long Penny may take to pick key words before the review is prepared without them. */
const KEY_WORDS_TIMEOUT = 20_000

/**
 * Has Penny pick and save the key words of those of `wordIds` that are phrases without any
 * (POST /api/agent/word-focus; at most 30). Resolves with the ones she saved; rejects with an
 * `ApiError` when she cannot answer.
 */
export async function pickKeyWords(
  wordIds: string[],
): Promise<Array<{ id: string; focus: string }>> {
  const answer = await request<{ words: Array<{ id: string; focus: string }> }>(
    '/api/agent/word-focus',
    { ...json('POST', { wordIds }), signal: AbortSignal.timeout(KEY_WORDS_TIMEOUT) },
  )
  return answer.words
}
