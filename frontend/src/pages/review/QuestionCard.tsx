import { useEffect, useRef, useState, type FormEvent } from 'react'
import { NotePaper } from '../../components/NotePaper.tsx'
import { SLOW_RATE } from '../../components/SpeakButton.tsx'
import { field, primaryButton, quietButton } from '../../components/styles.ts'
import { cancelSpeech, useSpeech } from '../../hooks/useSpeech.ts'
import { TOPIC_TONES, type Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { BooCrowd } from './BooCrowd.tsx'
import { promptStyle, rightText, TASKS, wrongText } from './card.ts'
import { chosenWordId } from './chosen.ts'
import { gapAnswer, gappedText, keyWordsOf } from './focus.ts'
import { HintButton } from './HintButton.tsx'
import { hintAt, hintLevels } from './hints.ts'
import { grade, type Question, type Response } from './quiz.ts'
import { spellingDiff, type Segment, type TypedGrade } from './spelling.ts'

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
  /** What a typed gap holds (the key words, or the whole term), and the text around it. */
  const gap = gapAnswer(question)
  const gapped = gappedText(question)
  /**
   * For a slip: the letters that were off, in what the gap holds and in the answer. Against
   * the whole phrase when more words were typed than the gap holds ("met hygiene standrds").
   */
  const diffTarget =
    gapped && typeof given === 'string' && wordCount(given) > wordCount(gapped.answer)
      ? gapped.parts.join(gapped.answer)
      : (gapped?.answer ?? word.term)
  const diff =
    slip && typeof given === 'string' ? spellingDiff(given, { ...word, term: diffTarget }) : null
  /** Whether the letters of the slip can be marked inside the gap. */
  const diffInGap = gapped !== null && diffTarget === gapped.answer
  /** The hint shown: the first letters from the start on Penny's gaps, else once asked for. */
  const freeLevel = question.kind === 'context-blank' ? 0 : -1
  const hintLevel = freeLevel + hints
  const hint = gap !== null && hintLevel >= 0 ? hintAt(gap, hintLevel) : null
  const moreHints = gap !== null && hintLevel < hintLevels(gap) - 1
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
              placeholder={
                question.kind === 'listen-type'
                  ? 'Type what you hear'
                  : gapped !== null
                    ? wordCount(gapped.answer) > 1
                      ? 'Type the missing words'
                      : 'Type the missing word'
                    : 'Type the word'
              }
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
            <div className="mt-8 motion-safe:animate-fade-up">
              <p className={`font-medium ${correct ? rightText : wrongText}`}>
                {slip
                  ? 'Almost! Watch the spelling:'
                  : hinted
                    ? 'Correct, with a hint'
                    : correct
                      ? 'Correct!'
                      : given === ''
                        ? 'Here is the answer'
                        : 'Not quite'}
              </p>
              {gapped && (
                <p className="mt-2 text-lg leading-snug wrap-anywhere">
                  {gapped.parts.map((part, index) => (
                    // The parts never change order, so their place is a safe key.
                    <span key={index}>
                      {index > 0 && (
                        <strong className="font-semibold text-grape">
                          {diff && diffInGap ? <Marked segments={diff.term} /> : gapped.answer}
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
              <button
                type="button"
                autoFocus
                onClick={() =>
                  onNext({
                    correct,
                    // A hint caps the answer at Hard, as a slip does (see hints.ts).
                    typo: slip || hinted,
                    ms: answeredAt - shownAt,
                    answeredAt: new Date(answeredAt),
                    ...(chosen && { chosenWordId: chosen }),
                  })
                }
                className={`${primaryButton} mt-6 min-h-11`}
              >
                {lastCard && correct ? 'See the result' : 'Next'}
              </button>
            </div>
          )}
        </div>
      </NotePaper>
    </>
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

/**
 * What the question shows: the term, a meaning, the example with a gap, mixed-up letters, or
 * buttons that read the term aloud.
 */
function Prompt({ question }: { question: Question }) {
  const { word } = question

  switch (question.kind) {
    case 'choose-meaning':
      return <h2 className={promptStyle}>{word.term}</h2>

    case 'true-false':
      return (
        <>
          <h2 className={promptStyle}>{word.term}</h2>
          <p className="mt-3 text-sm text-ink/70">means</p>
          <p className="mt-0.5 text-lg leading-snug wrap-anywhere whitespace-pre-line md:text-xl">
            {question.shown.meaning}
          </p>
        </>
      )

    case 'fill-blank':
      return (
        <>
          <h2 className={promptStyle}>
            {question.parts.map((part, index) => (
              // The parts never change order, so their place is a safe key.
              <span key={index}>
                {index > 0 && (
                  <span className="mx-1 inline-block w-20 border-b-2 border-current align-baseline">
                    <span className="sr-only">blank</span>
                  </span>
                )}
                {part}
              </span>
            ))}
          </h2>
          <p className="mt-4 wrap-anywhere whitespace-pre-line text-ink/80">
            <span className="text-sm text-ink/70">Meaning: </span>
            {word.meaning}
          </p>
        </>
      )

    case 'unscramble':
      return (
        <>
          <h2 className={promptStyle}>{word.meaning}</h2>
          <p className="sr-only">Letters: {[...question.letters].join(' ')}</p>
          <div aria-hidden className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
            {question.letters.split(' ').map((token, tokenIndex) => (
              <span key={tokenIndex} className="flex flex-wrap gap-1.5">
                {[...token].map((letter, letterIndex) => (
                  <span
                    key={letterIndex}
                    className="flex size-9 items-center justify-center rounded-xl bg-white text-lg font-medium shadow-[0_2px_0_rgba(50,44,82,0.12)] ring-1 ring-ink/10"
                  >
                    {letter}
                  </span>
                ))}
              </span>
            ))}
          </div>
        </>
      )

    case 'listen-type':
      return <ListenPrompt term={word.term} />

    case 'context-blank':
      return (
        <>
          <h2 className={promptStyle}>
            {question.parts.map((part, index) => (
              // The parts never change order, so their place is a safe key.
              <span key={index}>
                {index > 0 && (
                  <span className="mx-1 inline-block w-20 border-b-2 border-current align-baseline">
                    <span className="sr-only">gap</span>
                  </span>
                )}
                {part}
              </span>
            ))}
          </h2>
        </>
      )

    case 'pick-usage':
      return (
        <>
          <h2 className={promptStyle}>{word.term}</h2>
          <p className="mt-3 text-ink/80">Which sentence uses it the way a native speaker would?</p>
        </>
      )

    case 'type-term': {
      const split = keyWordsOf(word)
      if (!split) return <h2 className={promptStyle}>{word.meaning}</h2>
      // A phrase with key words: its meaning, and the phrase with only the key words left out.
      return (
        <>
          <h2 className={promptStyle}>{word.meaning}</h2>
          <p className="mt-4 text-xl leading-snug wrap-anywhere md:text-2xl">
            {split.before}
            <span className="mx-1 inline-block w-16 border-b-2 border-current align-baseline">
              <span className="sr-only">gap</span>
            </span>
            {split.after}
          </p>
        </>
      )
    }

    default:
      return <h2 className={promptStyle}>{word.meaning}</h2>
  }
}

/** How many words `text` has. */
function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length
}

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

/**
 * The prompt of a `listen-type` question: the term is read aloud once when the card appears,
 * and again on request, at normal speed or slowly. The term itself is never written here, not
 * even in a label: the answer shows it once the question is answered. Leaving the card stops
 * the reading.
 */
function ListenPrompt({ term }: { term: string }) {
  const { speaking, speak } = useSpeech()
  const [rate, setRate] = useState(1)

  useEffect(() => {
    speak(term)
    return () => cancelSpeech()
  }, [term, speak])

  function play(nextRate: number) {
    setRate(nextRate)
    speak(term, { rate: nextRate })
  }

  const playingNormal = speaking && rate !== SLOW_RATE
  const playingSlow = speaking && rate === SLOW_RATE
  const ring = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape'

  return (
    <>
      <h2 className={promptStyle}>What word do you hear?</h2>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => play(1)}
          data-speaking={playingNormal || undefined}
          className={`inline-flex min-h-16 items-center gap-3 rounded-full py-3 pr-6 pl-4 text-lg font-medium transition-[background-color,box-shadow,translate] duration-200 ease-soft hover:-translate-y-0.5 ${ring} ${playingNormal ? 'bg-grape text-white shadow-[0_12px_24px_-12px_rgba(109,92,232,0.7)]' : 'bg-white text-grape ring-1 ring-grape/30 hover:ring-grape/60'}`}
        >
          <ListenIcon playing={playingNormal} />
          Play the word
        </button>
        <button
          type="button"
          onClick={() => play(SLOW_RATE)}
          data-speaking={playingSlow || undefined}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-[background-color,box-shadow] duration-200 ease-soft ${ring} ${playingSlow ? 'bg-lilac text-grape ring-1 ring-grape/25' : 'bg-white text-ink-soft ring-1 ring-ink/10 hover:text-grape hover:ring-grape/50'}`}
        >
          Play slowly
        </button>
      </div>
    </>
  )
}

/** A speaker with two sound waves, which pulse while the word is read. */
function ListenIcon({ playing }: { playing: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-8 fill-none stroke-current stroke-[1.75]"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" className="fill-current/15" />
      <g className={playing ? 'animate-pulse motion-reduce:animate-none' : undefined}>
        <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
        <path d="M18.2 6.6a7.6 7.6 0 0 1 0 10.8" />
      </g>
    </svg>
  )
}

interface ChoiceProps {
  children: string
  /** True for the right answer. Shown only once the question is answered. */
  isAnswer: boolean
  /** True for the answer the user picked. */
  picked: boolean
  /** True once any answer has been picked: nothing can be picked after that. */
  answered: boolean
  onPick: () => void
  /** Centre the text, for one-word answers such as True and False. */
  centred?: boolean
}

/**
 * One answer to pick. After the question is answered the right one turns green and a wrong
 * pick turns red, each with a mark and a few words, so colour is not the only sign.
 */
export function Choice({
  children,
  isAnswer,
  picked,
  answered,
  onPick,
  centred = false,
}: ChoiceProps) {
  const wrongPick = picked && !isAnswer
  const look = !answered
    ? 'bg-white ring-1 ring-ink/10 hover:-translate-y-0.5 hover:ring-grape/50'
    : isAnswer
      ? `bg-[#e3f6ea] ring-2 ring-[#1d7a50] ${rightText}`
      : wrongPick
        ? `bg-[#fde3e3] ring-2 ring-[#b3261e] ${wrongText}`
        : 'bg-white/60 text-ink/60 ring-1 ring-ink/10'

  return (
    <button
      type="button"
      disabled={answered}
      onClick={onPick}
      className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-3 transition-[translate,box-shadow,background-color] duration-200 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:cursor-default ${centred ? 'justify-center font-medium' : 'text-left'} ${look}`}
    >
      <span className="min-w-0 wrap-anywhere whitespace-pre-line">{children}</span>
      {answered && isAnswer && (
        <>
          <span aria-hidden className={centred ? '' : 'ml-auto'}>
            ✓
          </span>
          <span className="sr-only"> (right answer)</span>
        </>
      )}
      {wrongPick && (
        <>
          <span aria-hidden className={centred ? '' : 'ml-auto'}>
            ✕
          </span>
          <span className="sr-only"> (your answer)</span>
        </>
      )}
    </button>
  )
}

interface TypedAnswerProps {
  focusOnMount: boolean
  /** What was sent as the answer: null before there is one, empty for "I don't know". */
  given: string | null
  correct: boolean
  placeholder: string
  onAnswer: (text: string) => void
  /** Shows a little more of the answer. Left out, there is no "Hint" button. */
  onHint?: () => void
  /** False when the hint shows all it ever will. */
  moreHints?: boolean
}

/**
 * The box the word is typed into, with "Check", "Hint" on a gap, and, for a word that will not
 * come, "I don't know".
 */
function TypedAnswer({
  focusOnMount,
  given,
  correct,
  placeholder,
  onAnswer,
  onHint,
  moreHints = false,
}: TypedAnswerProps) {
  const [draft, setDraft] = useState('')
  const box = useRef<HTMLInputElement>(null)
  const answered = given !== null
  const empty = draft.trim() === ''

  function check(event: FormEvent) {
    event.preventDefault()
    if (!answered && !empty) onAnswer(draft)
  }

  return (
    <form onSubmit={check} className="flex flex-wrap items-center gap-3">
      <input
        ref={box}
        type="text"
        aria-label="Your answer"
        placeholder={placeholder}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        readOnly={answered}
        aria-invalid={answered && !correct}
        autoFocus={focusOnMount}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`${field} max-w-sm min-w-0 flex-1 basis-56 ${correct ? 'ring-2! ring-[#1d7a50]!' : ''}`}
      />
      {!answered && (
        <>
          <button type="submit" disabled={empty} className={`${primaryButton} min-h-11`}>
            Check
          </button>
          {onHint && (
            <HintButton
              disabled={!moreHints}
              onHint={() => {
                onHint()
                // Back to the box, to type on with the hint in mind.
                box.current?.focus()
              }}
            />
          )}
          <button type="button" onClick={() => onAnswer('')} className={`${quietButton} min-h-11`}>
            I don’t know
          </button>
        </>
      )}
    </form>
  )
}
