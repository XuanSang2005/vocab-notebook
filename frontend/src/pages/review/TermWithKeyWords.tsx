import type { Word } from '../../types/word.ts'
import { keyWordsOf } from './focus.ts'

/**
 * A word's term with its key words, when it has some, in bold: the part its gaps ask for.
 */
export function TermWithKeyWords({ word }: { word: Word }) {
  const split = keyWordsOf(word)
  if (!split) return <>{word.term}</>
  return (
    <>
      {split.before}
      <strong className="font-semibold text-grape">{split.focus}</strong>
      {split.after}
    </>
  )
}
