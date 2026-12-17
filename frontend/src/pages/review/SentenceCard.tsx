import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { gradeSentence, type GradedKind, type SentenceGrade } from '../../api/agent.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { field, primaryButton, quietButton } from '../../components/styles.ts'
import { TOPIC_TONES, type Topic } from '../../types/topic.ts'
import type { Question } from './quiz.ts'
import { promptStyle, rightText, TASKS, wrongText } from './card.ts'
import { sheetFrame, type Outcome } from './QuestionCard.tsx'

type SentenceQuestion = Extract<Question, { kind: GradedKind }>

/** What a graded answer answers, sent to Penny with it: the Vietnamese sentence, or her question. */
function sourceOf(question: SentenceQuestion): { source?: string } {
  if (question.kind === 'translate') return { source: question.vietnamese }
  if (question.kind === 'answer-question') return { source: question.question }
  return {}
}

/** What the answer box asks for, by the kind. */
const PLACEHOLDERS: Record<GradedKind, string> = {
  translate: 'Write it in English',
  'write-sentence': 'Write your sentence',
  'answer-question': 'Answer in a sentence or two',
}

interface SentenceCardProps {
  question: SentenceQuestion
  /** The word's topic, when it has one. Sets the paper colour. */
  topic?: Topic
  /** Put the keyboard focus on the answer box when the card appears. */
  focusOnMount: boolean
  /** True when no other question is waiting, so a right answer ends the review. */
  lastCard: boolean
  onNext: (outcome: Outcome) => void
}

/**
 * Where the answer stands: being written, sent to Penny, graded by her, not graded because
 * she could not be reached (the learner may try again or judge it themselves), or given up.
 */
type Stage =
  | { name: 'writing' }
  | { name: 'grading' }
  | { name: 'graded'; grade: SentenceGrade }
  | { name: 'failed'; message: string }
  | { name: 'gave-up' }

/**
 * A question where the learner writes a whole sentence with the word: a translation of
 * Penny's Vietnamese sentence, a sentence of their own, or an answer to Penny's question.
 * Penny grades it: right, right but
 * for a small slip (which counts like a spelling slip: the word comes back a little sooner),
 * or wrong, with a short note and a better version. When she cannot be reached, the learner
 * can try again or say themselves whether they got it right.
 *
 * Give each card its own `key`, so a new card always starts unanswered.
 */
export function SentenceCard({
  question,
  topic,
  focusOnMount,
  lastCard,
  onNext,
}: SentenceCardProps) {
  const { word } = question
  const [draft, setDraft] = useState('')
  const [stage, setStage] = useState<Stage>({ name: 'writing' })
  const [shownAt] = useState(() => Date.now())
  /** When the sentence was first sent (not when the learner went on). */
  const [answeredAt, setAnsweredAt] = useState(0)
  const sentence = draft.trim()
  const locked = stage.name !== 'writing' && stage.name !== 'failed'

  async function check() {
    if (sentence === '' || stage.name === 'grading') return
    setAnsweredAt((first) => first || Date.now())
    setStage({ name: 'grading' })
    try {
      const grade = await gradeSentence({
        wordId: word.id,
        kind: question.kind,
        answer: sentence,
        ...sourceOf(question),
      })
      setStage({ name: 'graded', grade })
    } catch (error) {
      setStage({
        name: 'failed',
        message: error instanceof Error ? error.message : 'Penny could not grade this sentence.',
      })
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void check()
  }

  // Enter sends the sentence; Shift+Enter starts a new line.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void check()
    }
  }

  function giveUp() {
    setAnsweredAt((first) => first || Date.now())
    setStage({ name: 'gave-up' })
  }

  /** Goes on to the next card. `typo` marks a right answer that was not quite clean. */
  function next(correct: boolean, typo: boolean) {
    const at = answeredAt || Date.now()
    onNext({ correct, typo, ms: at - shownAt, answeredAt: new Date(at) })
  }

  const graded = stage.name === 'graded' ? stage.grade : null
  const correct = graded !== null && graded.verdict !== 'wrong'

  return (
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
        {question.kind === 'translate' ? (
          <>
            <h2 className={promptStyle} lang="vi">
              {question.vietnamese}
            </h2>
            <p className="mt-4 text-ink/80">
              Use <span className="font-semibold text-grape">{word.term}</span> in your translation.
            </p>
          </>
        ) : question.kind === 'answer-question' ? (
          <>
            <h2 className={promptStyle}>{question.question}</h2>
            <p className="mt-4 text-ink/80">
              Use <span className="font-semibold text-grape">{word.term}</span> in your answer.
            </p>
          </>
        ) : (
          <>
            <h2 className={promptStyle}>{word.term}</h2>
            <p className="mt-3 text-ink/80">
              Write a sentence that uses it, about anything you like.
            </p>
          </>
        )}
      </div>

      <form onSubmit={submit} className="mt-8 flex flex-col gap-3">
        <textarea
          aria-label={question.kind === 'answer-question' ? 'Your answer' : 'Your sentence'}
          placeholder={PLACEHOLDERS[question.kind]}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          readOnly={locked}
          rows={2}
          maxLength={500}
          autoFocus={focusOnMount}
          autoComplete="off"
          spellCheck={false}
          className={`${field} min-h-20 w-full resize-y ${correct ? 'ring-2! ring-[#1d7a50]!' : ''}`}
        />
        {(stage.name === 'writing' || stage.name === 'grading') && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={sentence === '' || stage.name === 'grading'}
              className={`${primaryButton} min-h-11`}
            >
              {stage.name === 'grading' ? 'Penny is reading…' : 'Check'}
            </button>
            {stage.name === 'writing' && (
              <button type="button" onClick={giveUp} className={`${quietButton} min-h-11`}>
                I don’t know
              </button>
            )}
          </div>
        )}
      </form>

      {/* Always in the page, so screen readers announce the result when it appears. */}
      <div aria-live="polite">
        {stage.name === 'failed' && (
          <div className="mt-6 motion-safe:animate-fade-up">
            <p className={wrongText}>{stage.message}</p>
            <p className="mt-1 text-sm text-ink/70">
              Try again, or check it yourself against the example below.
            </p>
            <WordBox question={question} />
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void check()}
                className={`${primaryButton} min-h-11`}
              >
                Try again
              </button>
              {/* Judged by the learner, so counted with care: right, but not cleanly. */}
              <button
                type="button"
                onClick={() => next(true, true)}
                className={`${quietButton} min-h-11`}
              >
                I got it right
              </button>
              <button
                type="button"
                onClick={() => next(false, false)}
                className={`${quietButton} min-h-11`}
              >
                I got it wrong
              </button>
            </div>
          </div>
        )}

        {(graded || stage.name === 'gave-up') && (
          <div className="mt-8 motion-safe:animate-fade-up">
            <p className={`font-medium ${correct ? rightText : wrongText}`}>
              {graded === null
                ? 'Here is the answer'
                : graded.verdict === 'correct'
                  ? 'Correct!'
                  : graded.verdict === 'minor'
                    ? 'Almost! One small slip:'
                    : 'Not quite'}
            </p>
            {graded && (
              <p className="mt-1 leading-snug wrap-anywhere" lang="vi">
                {graded.feedback}
              </p>
            )}
            {graded?.better && (
              <p className="mt-3 text-sm text-ink/70">
                {graded.verdict === 'wrong' ? 'A better way: ' : 'More natural: '}
                <span className="text-base font-medium wrap-anywhere text-ink">
                  {graded.better}
                </span>
              </p>
            )}
            <WordBox question={question} />
            {/* The answer controls are spent, so the focus moves here: Enter goes on. */}
            <button
              type="button"
              autoFocus
              onClick={() => next(correct, graded?.verdict === 'minor')}
              className={`${primaryButton} mt-6 min-h-11`}
            >
              {lastCard && correct ? 'See the result' : 'Next'}
            </button>
          </div>
        )}
      </div>
    </NotePaper>
  )
}

/**
 * The word in full, with a good translation of Penny's sentence for a translation, a sample
 * answer for her question, or else the learner's own example.
 */
function WordBox({ question }: { question: SentenceQuestion }) {
  const { word } = question
  return (
    <div
      role="group"
      aria-label="The word"
      className="mt-3 rounded-2xl bg-white/75 px-4 py-3 ring-1 ring-ink/10"
    >
      <p className="font-display text-xl tracking-tight wrap-anywhere">{word.term}</p>
      <p className="mt-1 wrap-anywhere whitespace-pre-line">{word.meaning}</p>
      {question.kind === 'translate' ? (
        <p className="mt-1.5 wrap-anywhere">
          <span className="text-sm text-ink/70">One way to say it: </span>
          <span className="font-hand text-lg leading-tight text-grape">{question.reference}</span>
        </p>
      ) : question.kind === 'answer-question' ? (
        <p className="mt-1.5 wrap-anywhere">
          <span className="text-sm text-ink/70">One way to answer: </span>
          <span className="font-hand text-lg leading-tight text-grape">{question.sample}</span>
        </p>
      ) : (
        word.example && (
          <p className="mt-1.5 font-hand text-lg leading-tight wrap-anywhere whitespace-pre-line text-grape">
            {word.example}
          </p>
        )
      )}
    </div>
  )
}
