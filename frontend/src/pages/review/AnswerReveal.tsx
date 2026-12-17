import { primaryButton } from '../../components/styles.ts'
import { rightText, wrongText } from './card.ts'
import { slipDiff, verdictText } from './cardState.ts'
import { gappedText } from './focus.ts'
import type { Question, Response } from './quiz.ts'
import type { Segment } from './spelling.ts'
import { TermWithKeyWords } from './TermWithKeyWords.tsx'

interface AnswerRevealProps {
  question: Question
  /** The answer given: empty for "I don't know". */
  given: Response
  /** True for a right answer, one with a small spelling slip included. */
  correct: boolean
  /** Right, with a small spelling slip: the letters that were off are marked. */
  slip: boolean
  /** Right, found with a hint. */
  hinted: boolean
  /** True when no other question is waiting, so a right answer ends the review. */
  lastCard: boolean
  /** Goes on to the next card. */
  onNext: () => void
}

/**
 * What a question card shows once it is answered: whether the answer was right, the sentence
 * with its gap filled in, the word in full, the letters of a slip, and the button that goes on.
 */
export function AnswerReveal({
  question,
  given,
  correct,
  slip,
  hinted,
  lastCard,
  onNext,
}: AnswerRevealProps) {
  const { word } = question
  const gapped = gappedText(question)
  const diff = slip && typeof given === 'string' ? slipDiff(question, given) : null

  return (
    <div className="mt-8 motion-safe:animate-fade-up">
      <p className={`font-medium ${correct ? rightText : wrongText}`}>
        {verdictText({ given, correct, slip, hinted })}
      </p>
      {gapped && (
        <p className="mt-2 text-lg leading-snug wrap-anywhere">
          {gapped.parts.map((part, index) => (
            // The parts never change order, so their place is a safe key.
            <span key={index}>
              {index > 0 && (
                <strong className="font-semibold text-grape">
                  {diff?.inGap ? <Marked segments={diff.term} /> : gapped.answer}
                </strong>
              )}
              {part}
            </span>
          ))}
        </p>
      )}
      <div
        role="group"
        aria-label="The word"
        className="mt-2 rounded-2xl bg-white/75 px-4 py-3 ring-1 ring-ink/10"
      >
        <p className="font-display text-xl tracking-tight wrap-anywhere">
          {diff && gapped === null ? (
            <Marked segments={diff.term} />
          ) : (
            <TermWithKeyWords word={word} />
          )}
        </p>
        <p className="mt-1 wrap-anywhere whitespace-pre-line">{word.meaning}</p>
        {word.example && (
          <p className="mt-1.5 font-hand text-lg leading-tight wrap-anywhere whitespace-pre-line text-grape">
            {word.example}
          </p>
        )}
      </div>
      {/* Only when the answer has letters to mark: the box above already shows it. */}
      {diff?.answer.some((segment) => segment.wrong) && (
        <p className="mt-2 text-sm text-ink/70">
          You wrote{' '}
          <span className="font-medium wrap-anywhere text-ink">
            <Marked segments={diff.answer} />
          </span>
        </p>
      )}
      {/* The answer controls are spent, so the focus moves here: Enter goes on. */}
      <button type="button" autoFocus onClick={onNext} className={`${primaryButton} mt-6 min-h-11`}>
        {lastCard && correct ? 'See the result' : 'Next'}
      </button>
    </div>
  )
}

/**
 * Text with the letters of a spelling slip marked: on a soft yellow, underlined, so colour is
 * not the only sign.
 */
function Marked({ segments }: { segments: Segment[] }) {
  return segments.map((segment, index) =>
    // The segments never change order, so their place is a safe key.
    segment.wrong ? (
      <mark
        key={index}
        className="rounded-sm bg-[#ffe7a3] text-inherit underline decoration-[#b3261e] decoration-2 underline-offset-4"
      >
        {segment.text}
      </mark>
    ) : (
      <span key={index}>{segment.text}</span>
    ),
  )
}
