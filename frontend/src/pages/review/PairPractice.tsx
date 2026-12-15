import { useState } from 'react'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { PAIR_KIND, type WordComparison } from '../../types/confusion.ts'
import type { Word } from '../../types/word.ts'
import { rightText, wrongText } from './card.ts'
import { pairQuestions } from './pairPractice.ts'
import { deliver, recordAnswer } from './progress.ts'
import { Choice } from './QuestionCard.tsx'

interface PairPracticeProps {
  card: WordComparison
  pair: [Word, Word]
  /** Back to Penny's card. */
  onDone: () => void
}

/**
 * A short practice on one pair: each of Penny's example sentences with the word left out, and
 * only the two words to choose from (see pairPractice.ts). Every answer is saved like a review
 * answer (POST /api/reviews, kind `pick-between`), so it moves the word's spaced repetition
 * on, and a wrong pick is noted as another mix-up of the pair.
 */
export function PairPractice({ card, pair, onDone }: PairPracticeProps) {
  const [round, setRound] = useState(0)
  return (
    <Round
      key={round}
      card={card}
      pair={pair}
      onAgain={() => setRound(round + 1)}
      onDone={onDone}
    />
  )
}

/** One go through the questions. A new `key` starts a new go, in a new order. */
function Round({ card, pair, onAgain, onDone }: PairPracticeProps & { onAgain: () => void }) {
  const [questions] = useState(() => pairQuestions(card, pair))
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [shownAt, setShownAt] = useState(() => Date.now())
  const [right, setRight] = useState(0)
  const [saveFailed, setSaveFailed] = useState(false)

  if (questions.length === 0) {
    return (
      <>
        <p>Penny’s sentences cannot be used for practice this time.</p>
        <button type="button" onClick={onDone} className={`${quietButton} mt-6 min-h-11`}>
          Back to the card
        </button>
      </>
    )
  }

  if (index >= questions.length) {
    return (
      <>
        <p className="font-display text-2xl tracking-tight">
          {right} of {questions.length} right
        </p>
        <p className="mt-1 text-ink-soft">
          {right === questions.length
            ? 'Nicely told apart.'
            : 'These two will come back in your reviews.'}
        </p>
        {saveFailed && <p className="mt-2 text-sm text-ink-soft">Couldn’t save every answer.</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" autoFocus onClick={onAgain} className={`${primaryButton} min-h-11`}>
            Practice again
          </button>
          <button type="button" onClick={onDone} className={`${quietButton} min-h-11`}>
            Back to the card
          </button>
        </div>
      </>
    )
  }

  const question = questions[index]!
  const answered = picked !== null
  const correct = picked === question.word.id

  function pick(word: Word) {
    if (answered) return
    const isRight = word.id === question.word.id
    setPicked(word.id)
    if (isRight) setRight(right + 1)
    const answer = recordAnswer(
      question.word.id,
      PAIR_KIND,
      isRight,
      Date.now() - shownAt,
      new Date(),
      false,
      isRight ? null : question.other.id,
    )
    // Saved at once: the pop-up can be closed at any moment.
    deliver([answer]).catch(() => setSaveFailed(true))
  }

  function next() {
    setIndex(index + 1)
    setPicked(null)
    setShownAt(Date.now())
  }

  return (
    <>
      <p className="font-hand text-xl leading-none text-grape">which word fits?</p>
      <p className="mt-1 text-sm text-ink-soft">
        {index + 1} of {questions.length}
      </p>
      <h3 className="mt-3 text-lg leading-snug wrap-anywhere">
        {question.parts.map((part, at) => (
          // The parts never change order, so their place is a safe key.
          <span key={at}>
            {at > 0 &&
              (answered ? (
                <strong className="font-semibold text-grape">{question.answer}</strong>
              ) : (
                <span className="text-ink-soft">
                  _____<span className="sr-only"> (gap)</span>
                </span>
              ))}
            {part}
          </span>
        ))}
      </h3>
      <div role="group" aria-label="Answers" className="mt-5 grid grid-cols-2 gap-3.5">
        {question.options.map((option) => (
          <Choice
            key={option.id}
            isAnswer={option.id === question.word.id}
            picked={picked === option.id}
            answered={answered}
            onPick={() => pick(option)}
            centred
          >
            {option.term}
          </Choice>
        ))}
      </div>
      <div aria-live="polite">
        {answered && (
          <div className="mt-5">
            <p className={`font-medium ${correct ? rightText : wrongText}`}>
              {correct ? 'Correct!' : 'Not quite'}
            </p>
            <button
              type="button"
              autoFocus
              onClick={next}
              className={`${primaryButton} mt-4 min-h-11`}
            >
              {index + 1 === questions.length ? 'See the result' : 'Next'}
            </button>
          </div>
        )}
      </div>
    </>
  )
}
