import { Link } from 'react-router'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'

/**
 * The warning under the term when the notebook already has a word with that term. It only
 * informs: the word can still be saved (the same term may have another meaning).
 */
export function DuplicateNotice({ word }: { word: Word }) {
  return (
    <p role="status" className="text-sm text-[#8a5a00]">
      You already have{' '}
      <Link
        to={paths.word(word.id)}
        className="font-medium underline decoration-current/40 underline-offset-2 hover:decoration-current focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
      >
        “{word.term}”
      </Link>
    </p>
  )
}
