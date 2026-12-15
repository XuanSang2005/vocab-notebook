import type { WordComparison } from '../../types/confusion.ts'
import type { Word } from '../../types/word.ts'
import { blankOut, shuffle, type Random } from './quiz.ts'

/**
 * "Which word fits?": one of Penny's example sentences with the word left out, and only the
 * two words of the pair to choose from. Practising the exact pair the learner mixes up, in
 * a sentence where only one fits, is what tells the two apart; four options from all over
 * the notebook would not.
 */
export interface PairQuestion {
  /** The word that fits. */
  word: Word
  /** The other word of the pair: picking it is the mix-up. */
  other: Word
  /** The sentence cut where the word stands: a gap goes between the parts. */
  parts: string[]
  /** The word as the sentence spells it. */
  answer: string
  /** The two words, in the order to show them. The same for every question of the pair. */
  options: [Word, Word]
}

/**
 * The questions from Penny's card for `pair`, in random order. An example that cannot be
 * blanked out, or that is about neither word, is left out.
 */
export function pairQuestions(
  card: WordComparison,
  pair: readonly [Word, Word],
  random: Random = Math.random,
): PairQuestion[] {
  // Alphabetical, so the two buttons do not swap places from one question to the next.
  const options = [...pair].sort((a, b) => a.term.localeCompare(b.term)) as [Word, Word]
  const questions = card.examples.flatMap((example): PairQuestion[] => {
    const word = pair.find((one) => one.id === example.wordId)
    const other = pair.find((one) => one.id !== example.wordId)
    const parts = blankOut(example.sentence, example.answer)
    if (!word || !other || !parts) return []
    return [{ word, other, parts, answer: example.answer, options }]
  })
  return shuffle(questions, random)
}
