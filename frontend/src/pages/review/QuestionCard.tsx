import { useState } from 'react'
import { NotePaper } from '../../components/NotePaper.tsx'
import { quietButton } from '../../components/styles.ts'
import { TOPIC_TONES, type Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { AnswerReveal } from './AnswerReveal.tsx'
import { BooCrowd } from './BooCrowd.tsx'
import { TASKS } from './card.ts'
import { hintFor, typedPlaceholder } from './cardState.ts'
import { chosenWordId } from './chosen.ts'
import { Choice } from './Choice.tsx'
import { gapAnswer } from './focus.ts'
import { Prompt } from './Prompt.tsx'
import { grade, type Question, type Response } from './quiz.ts'
import type { TypedGrade } from './spelling.ts'
import { TypedAnswer } from './TypedAnswer.tsx'

// Other cards of the review use these: they are kept importable from here.
export { Choice } from './Choice.tsx'
export { TermWithKeyWords } from './TermWithKeyWords.tsx'

/** The shadow and outline every sheet on this page has. */
export const sheetFrame = 'shadow-[0_40px_80px_-50px_rgba(109,92,232,0.55)] ring-1 ring-ink/5'

interface QuestionCardProps {
  question: Question
  /** The word's topic, when it has one. Sets the paper colour. */
  topic?: Topic
  /** Every word in the notebook: a typed answer that is another of them is never a slip. */
  pool?: Word[]
  /** Put the keyboard focus on the answer box when the card appears, if it has one. */
  focusOnMount: boolean
  /** True when no other question is waiting, so a right answer ends the review. */
  lastCard: boolean
  /** Called when the user leaves the card, with how the answer went. */
  onNext: (outcome: Outcome) => void
}

/** How a question was answered. */
export interface Outcome {
  /** True for a right answer, one with a small spelling slip included. */
  correct: boolean
  /**
   * True when the answer was right but not cleanly: a small spelling slip (see `gradeTyped`),
   * or found with a hint. Spaced repetition then rates it Hard at most.
   */
  typo: boolean
  /** Milliseconds from the card appearing to the answer. */
  ms: number
  /** When the answer was given (not when the user went on). */
  answeredAt: Date
  /** For a wrong pick among the learner's own words: the word picked (see chosen.ts). */
  chosenWordId?: string
}

/**
 * One question of the review: what is asked, the way to answer it (a box to type in, or
 * answers to pick from) and, once answered, whether it was right, the word in full and the
 * button that goes on. A typed answer with a small slip counts as right, and the card shows
 * which letters were off.
 *
 * Give each card its own `key`, so a new card always starts unanswered.
 */
export function QuestionCard({
  question,
  topic,
  pool = [],
  focusOnMount,
  lastCard,
  onNext,
}: QuestionCardProps) {
  /** The answer given; null until there is one. */
  const [given, setGiven] = useState<Response | null>(null)
  /** How the answer went, decided once when it is given. */
  const [result, setResult] = useState<TypedGrade>('wrong')
  const [shownAt] = useState(() => Date.now())
  /** When the answer was given, in milliseconds since 1970. */
  const [answeredAt, setAnsweredAt] = useState(0)
  /** How many times "Hint" was pressed (see hints.ts). */
  const [hints, setHints] = useState(0)
  const { word } = question
  const answered = given !== null
  const correct = answered && result !== 'wrong'
  const slip = answered && result === 'close'
  /** A right answer found with a hint: known, but not cleanly. */
  const hinted = correct && hints > 0
  /** What a typed gap holds (the key words, or the whole term), and the hint shown on it. */
  const gap = gapAnswer(question)
  const { hint, moreHints } = hintFor(question, hints)
  // A wrong answer is booed. Giving up ("I don't know", an empty answer) is not.
  const booed = answered && !correct && given !== ''
  const chosen = answered && !correct ? chosenWordId(question, given) : null

  function give(response: Response) {
    if (answered) return
    setGiven(response)
    setResult(grade(question, response, pool))
    setAnsweredAt(Date.now())
  }

  return (
    <>
      {booed && <BooCrowd />}
      <NotePaper
        size="page"
        tone={topic ? TOPIC_TONES[topic.color] : 'bg-white'}
        className={`py-9 pr-5 sm:pr-8 md:py-12 md:pr-12 ${sheetFrame}`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-hand text-xl leading-none text-grape">{TASKS[question.kind]}</p>
          {topic && (
            <p className="text-sm text-ink/70">
              <span className="sr-only">Topic: </span>
              {topic.name}
            </p>
          )}
        </div>

        <div className="mt-5">
          <Prompt question={question} />
          {/* Always in the page for a gap, so screen readers announce each new hint. */}
          {gap !== null && (
            <p
              aria-live="polite"
              className={hint === null ? undefined : 'mt-4 text-sm text-ink/70'}
            >
              {hint !== null && (
                <>
                  Starts with <span className="font-medium text-ink">{hint}</span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="mt-8">
          {question.kind === 'choose-meaning' || question.kind === 'choose-term' ? (
            <ul
              aria-label="Answers"
              className={`grid gap-3.5 ${question.kind === 'choose-term' ? 'sm:grid-cols-2' : ''}`}
            >
              {question.options.map((option) => (
                <li key={option.id}>
                  <Choice
                    isAnswer={option.id === word.id}
                    picked={given === option.id}
                    answered={answered}
                    onPick={() => give(option.id)}
                  >
                    {question.kind === 'choose-meaning' ? option.meaning : option.term}
                  </Choice>
                </li>
              ))}
            </ul>
          ) : question.kind === 'pick-usage' ? (
            <>
              <ul aria-label="Answers" className="grid gap-3.5">
                {question.options.map((option, index) => (
                  // The options never change order, so their place is a safe key.
                  <li key={index}>
                    <Choice
                      isAnswer={index === question.answer}
                      picked={given === String(index)}
                      answered={answered}
                      onPick={() => give(String(index))}
                    >
                      {option.sentence}
                    </Choice>
                    {answered && option.note && (
                      <p className="mt-1.5 px-4 text-sm leading-snug wrap-anywhere text-ink/75">
                        {option.note}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              {!answered && (
                <button
                  type="button"
                  onClick={() => give('')}
                  className={`${quietButton} mt-4 min-h-11`}
                >
                  I don’t know
                </button>
              )}
            </>
          ) : question.kind === 'true-false' ? (
            <div role="group" aria-label="Answers" className="grid max-w-sm grid-cols-2 gap-3.5">
              {[true, false].map((value) => (
                <Choice
                  key={String(value)}
                  isAnswer={value === (question.shown.id === word.id)}
                  picked={given === value}
                  answered={answered}
                  onPick={() => give(value)}
                  centred
                >
                  {value ? 'True' : 'False'}
                </Choice>
              ))}
            </div>
          ) : (
            <TypedAnswer
              focusOnMount={focusOnMount}
              given={typeof given === 'string' ? given : null}
              correct={correct}
              placeholder={typedPlaceholder(question)}
              onAnswer={give}
              {...(gap !== null && {
                onHint: () => setHints((count) => count + 1),
                moreHints,
              })}
            />
          )}
        </div>

        {/* Always in the page, so screen readers announce the result when it appears. */}
        <div aria-live="polite">
          {answered && (
            <AnswerReveal
              question={question}
              given={given}
              correct={correct}
              slip={slip}
              hinted={hinted}
              lastCard={lastCard}
              onNext={() =>
                onNext({
                  correct,
                  // A hint caps the answer at Hard, as a slip does (see hints.ts).
                  typo: slip || hinted,
                  ms: answeredAt - shownAt,
                  answeredAt: new Date(answeredAt),
                  ...(chosen && { chosenWordId: chosen }),
                })
              }
            />
          )}
        </div>
      </NotePaper>
    </>
  )
}
