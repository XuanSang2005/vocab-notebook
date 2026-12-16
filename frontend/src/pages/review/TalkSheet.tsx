import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { gradeTalk, type Talk, type TalkGrade, type WordVerdict } from '../../api/talk.ts'
import { SpeakButton } from '../../components/SpeakButton.tsx'
import { field, primaryButton, quietButton } from '../../components/styles.ts'
import { paths } from '../../routes.ts'
import { timeUntil, type ReviewResult } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { promptStyle, rightText, wrongText } from './card.ts'
import { deliver, recordAnswer, type RecordedAnswer } from './progress.ts'
import { Sheet } from './StorySheet.tsx'
import { forgetTalk, outcomeOf, TALK_KIND } from './talk.ts'

interface TalkSheetProps {
  talk: Talk
  /** The words the questions were asked about. */
  words: Word[]
  /** Asks for a new talk with the words due next. */
  onAnother: () => void
}

/**
 * Where the answer on screen stands: being written, sent to Penny, graded by her, not graded
 * because she could not be reached (the learner may try again or judge it themselves), or
 * given up.
 */
type Stage =
  | { name: 'writing' }
  | { name: 'grading' }
  | { name: 'graded'; grade: TalkGrade }
  | { name: 'failed'; message: string }
  | { name: 'gave-up' }

/** How each word of the talk went, once its question is done. */
type Results = Record<string, WordVerdict>

/**
 * Penny's questions one at a time: the question, the words to use as chips, a box for the
 * answer. Penny grades each answer word by word (used well, a small slip, wrong or left out)
 * with a note on each, a note on the whole answer and a better version, then the next
 * question. When she cannot grade, the learner can try again or say whether they used the
 * words right, as on a sentence card of the usual review. At the end, how each word went and
 * when it comes back.
 *
 * Each word of a question is saved as its own answer (`talk-answer`) as soon as the learner
 * goes on from it. Its time is the time spent on the question, for every word of it.
 */
export function TalkSheet({ talk, words, onAnother }: TalkSheetProps) {
  const byId = new Map(words.map((word) => [word.id, word]))
  // A question whose word is not there (it cannot happen with the server's checks) is skipped.
  const questions = talk.questions.filter((one) => one.wordIds.every((id) => byId.has(id)))

  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<Results>({})
  const [saving, setSaving] = useState({ sending: 0, failed: [] as RecordedAnswer[] })
  const [comebacks, setComebacks] = useState<Record<string, ReviewResult>>({})

  function send(answers: RecordedAnswer[]) {
    setSaving((now) => ({
      sending: now.sending + 1,
      failed: now.failed.filter((one) => !answers.includes(one)),
    }))
    deliver(answers).then(
      (saved) => {
        setComebacks((known) => ({
          ...known,
          ...Object.fromEntries(saved.map((result) => [result.wordId, result])),
        }))
        setSaving((now) => ({ ...now, sending: now.sending - 1 }))
      },
      () => setSaving((now) => ({ sending: now.sending - 1, failed: [...now.failed, ...answers] })),
    )
  }

  /** Saves how each word of the question on screen went, and goes on. */
  function done(verdicts: Results, ms: number, answeredAt: Date) {
    const answers = Object.entries(verdicts).map(([wordId, verdict]) => {
      const { correct, typo } = outcomeOf(verdict)
      return recordAnswer(wordId, TALK_KIND, correct, ms, answeredAt, typo)
    })
    // This talk has started: the next one with these words is a new one.
    if (index === 0) forgetTalk(words)
    setResults((now) => ({ ...now, ...verdicts }))
    setIndex((now) => now + 1)
    send(answers)
  }

  const savingLine = (
    <div aria-live="polite" className="mt-6 text-sm text-ink-soft">
      {saving.sending > 0 && <p>Saving your progress…</p>}
      {saving.sending === 0 && saving.failed.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2">
          Couldn’t save your progress.
          <button
            type="button"
            onClick={() => send(saving.failed)}
            className="min-h-11 rounded-full px-2 font-medium text-grape underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
          >
            Retry
          </button>
        </p>
      )}
    </div>
  )

  const question = questions[index]
  if (question) {
    return (
      <>
        <QuestionStep
          // A new step for each question, so it always starts unanswered.
          key={index}
          place={index}
          count={questions.length}
          question={question.question}
          sample={question.sample}
          words={question.wordIds.map((id) => byId.get(id)!)}
          onDone={done}
        />
        {saving.failed.length > 0 && savingLine}
      </>
    )
  }

  const asked = questions.flatMap((one) => one.wordIds.map((id) => byId.get(id)!))
  const right = asked.filter((word) => results[word.id] !== 'wrong').length

  return (
    <Sheet>
      <div aria-live="polite">
        <p className="font-hand text-xl leading-none text-grape">your talk with Penny</p>
        <h2 className="mt-3 font-display text-2xl tracking-tight sm:text-3xl">
          {right} of {asked.length} words used well
        </h2>
      </div>
      <ul aria-label="Words in this talk" className="mt-6 grid gap-2.5">
        {asked.map((word) => (
          <WordLine
            key={word.id}
            word={word}
            verdict={results[word.id] ?? 'wrong'}
            comeback={comebacks[word.id]}
          />
        ))}
      </ul>
      {savingLine}
      <div className="mt-5 flex flex-wrap gap-3">
        {/* Not while saving: the server would still count these words as due, and the next
            talk would be about them again. */}
        <button
          type="button"
          autoFocus
          onClick={onAnother}
          disabled={saving.sending > 0}
          className={`${primaryButton} min-h-11`}
        >
          Talk again
        </button>
        <Link to={paths.review} className={`${quietButton} min-h-11`}>
          Go to your review
        </Link>
      </div>
    </Sheet>
  )
}

interface QuestionStepProps {
  /** The place of this question in the talk, from 0, and how many there are. */
  place: number
  count: number
  question: string
  sample: string
  words: Word[]
  onDone: (verdicts: Results, ms: number, answeredAt: Date) => void
}

/** One question: write the answer, have Penny grade it, see how each word went. */
function QuestionStep({ place, count, question, sample, words, onDone }: QuestionStepProps) {
  const [draft, setDraft] = useState('')
  const [stage, setStage] = useState<Stage>({ name: 'writing' })
  const [shownAt] = useState(() => Date.now())
  /** When the answer was first sent (not when the learner went on). */
  const [answeredAt, setAnsweredAt] = useState(0)
  const answer = draft.trim()
  const locked = stage.name !== 'writing' && stage.name !== 'failed'
  const last = place === count - 1

  async function check() {
    if (answer === '' || stage.name === 'grading') return
    setAnsweredAt((first) => first || Date.now())
    setStage({ name: 'grading' })
    try {
      const grade = await gradeTalk({ question, wordIds: words.map((word) => word.id), answer })
      setStage({ name: 'graded', grade })
    } catch (error) {
      setStage({
        name: 'failed',
        message: error instanceof Error ? error.message : 'Penny could not grade this answer.',
      })
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void check()
  }

  // Enter sends the answer; Shift+Enter starts a new line.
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

  /** Every word of the question with the same verdict: judged by the learner, or given up. */
  const all = (verdict: WordVerdict): Results =>
    Object.fromEntries(words.map((word) => [word.id, verdict]))

  function finish(verdicts: Results) {
    const at = answeredAt || Date.now()
    onDone(verdicts, at - shownAt, new Date(at))
  }

  const graded = stage.name === 'graded' ? stage.grade : null

  return (
    <Sheet>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-hand text-xl leading-none text-grape">answer Penny</p>
        <p className="text-sm text-ink/70">
          Question {place + 1} of {count}
        </p>
      </div>

      <h2 className={`mt-5 ${promptStyle}`}>{question}</h2>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-ink/80">Use:</span>
        <ul aria-label="Words to use" className="flex flex-wrap gap-2">
          {words.map((word) => (
            <li
              key={word.id}
              className="rounded-full bg-white/80 px-3 py-1 font-medium wrap-anywhere text-grape ring-1 ring-grape/30"
            >
              {word.term}
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={submit} className="mt-7 flex flex-col gap-3">
        <textarea
          aria-label="Your answer"
          placeholder="Answer in two or three sentences"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          readOnly={locked}
          rows={3}
          maxLength={500}
          autoFocus={place > 0}
          autoComplete="off"
          spellCheck={false}
          className={`${field} min-h-24 w-full resize-y`}
        />
        {(stage.name === 'writing' || stage.name === 'grading') && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={answer === '' || stage.name === 'grading'}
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
              Try again, or check it yourself against Penny’s answer below.
            </p>
            <SampleBox sample={sample} />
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
                onClick={() => finish(all('minor'))}
                className={`${quietButton} min-h-11`}
              >
                I used them right
              </button>
              <button
                type="button"
                onClick={() => finish(all('wrong'))}
                className={`${quietButton} min-h-11`}
              >
                I got them wrong
              </button>
            </div>
          </div>
        )}

        {(graded || stage.name === 'gave-up') && (
          <div className="mt-8 motion-safe:animate-fade-up">
            {graded && (
              <>
                <ul aria-label="How you used the words" className="grid gap-2">
                  {graded.words.map((one) => {
                    const word = words.find((each) => each.id === one.wordId)
                    return word ? <WordVerdictLine key={one.wordId} word={word} {...one} /> : null
                  })}
                </ul>
                <p className="mt-4 leading-snug wrap-anywhere" lang="vi">
                  {graded.feedback}
                </p>
                {graded.better && (
                  <p className="mt-3 text-sm text-ink/70">
                    Better:{' '}
                    <span className="text-base font-medium wrap-anywhere text-ink">
                      {graded.better}
                    </span>
                  </p>
                )}
              </>
            )}
            {stage.name === 'gave-up' && (
              <p className={`font-medium ${wrongText}`}>Here is one way</p>
            )}
            <SampleBox sample={sample} />
            {/* The answer controls are spent, so the focus moves here: Enter goes on. */}
            <button
              type="button"
              autoFocus
              onClick={() =>
                finish(
                  graded
                    ? Object.fromEntries(graded.words.map((one) => [one.wordId, one.verdict]))
                    : all('wrong'),
                )
              }
              className={`${primaryButton} mt-6 min-h-11`}
            >
              {last ? 'See how it went' : 'Next question'}
            </button>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/** How each verdict reads, and its colour. */
const VERDICT_LOOK: Record<WordVerdict, { label: string; mark: string; tone: string }> = {
  correct: { label: 'used well', mark: '✓', tone: rightText },
  minor: { label: 'a small slip', mark: '✓', tone: 'text-ink/75' },
  wrong: { label: 'not quite', mark: '✕', tone: wrongText },
}

/** One word of a graded answer: Penny's verdict and her note on it. */
function WordVerdictLine({
  word,
  verdict,
  note,
}: {
  word: Word
  verdict: WordVerdict
  note: string
}) {
  const look = VERDICT_LOOK[verdict]
  return (
    <li className="rounded-2xl bg-white/75 px-4 py-3 ring-1 ring-ink/10">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span aria-hidden className={look.tone}>
          {look.mark}
        </span>
        <span className="font-semibold wrap-anywhere">{word.term}</span>
        <span className={`text-sm ${look.tone}`}>{look.label}</span>
      </p>
      <p className="mt-0.5 text-sm wrap-anywhere" lang="vi">
        {note}
      </p>
    </li>
  )
}

/** Penny's own answer to the question, with every word used. */
function SampleBox({ sample }: { sample: string }) {
  return (
    <p className="mt-4 rounded-2xl bg-white/75 px-4 py-3 wrap-anywhere ring-1 ring-ink/10">
      <span className="text-sm text-ink/70">One way to answer: </span>
      <span className="font-hand text-lg leading-tight text-grape">{sample}</span>
    </p>
  )
}

/** One word of the talk in the list at the end: how it went, and when it comes back. */
function WordLine({
  word,
  verdict,
  comeback,
}: {
  word: Word
  verdict: WordVerdict
  comeback: ReviewResult | undefined
}) {
  const look = VERDICT_LOOK[verdict]
  return (
    <li className="rounded-2xl bg-white/75 px-4 py-3 ring-1 ring-ink/10">
      <div className="flex flex-wrap items-center gap-x-2">
        <span aria-hidden className={look.tone}>
          {look.mark}
        </span>
        <span className="font-display text-lg tracking-tight wrap-anywhere">
          <Link to={paths.word(word.id)} className="hover:text-grape hover:underline">
            {word.term}
          </Link>
        </span>
        <SpeakButton text={word.term} />
        <span className={`text-sm ${look.tone}`}>{look.label}</span>
        {comeback && (
          <span className="ml-auto text-sm text-ink/70">Back {timeUntil(comeback.due)}</span>
        )}
      </div>
      <p className="mt-0.5 wrap-anywhere whitespace-pre-line">{word.meaning}</p>
    </li>
  )
}
