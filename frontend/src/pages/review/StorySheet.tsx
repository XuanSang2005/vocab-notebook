import {
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { Link } from 'react-router'
import type { ComprehensionQuestion, Story } from '../../api/story.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { SpeakButton } from '../../components/SpeakButton.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { paths } from '../../routes.ts'
import { timeUntil, type ReviewResult } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { rightText, wrongText } from './card.ts'
import { HintButton } from './HintButton.tsx'
import { hintAt, hintLevels } from './hints.ts'
import { deliver, recordAnswer, type RecordedAnswer } from './progress.ts'
import { sheetFrame, TermWithKeyWords } from './QuestionCard.tsx'
import type { TypedGrade } from './spelling.ts'
import { blanksOf, forgetStory, gradeBlank, STORY_KIND, type Blank } from './story.ts'

/** The sheet of paper every state of the story page is written on. */
export function Sheet({ children, tone = 'bg-white' }: { children: ReactNode; tone?: string }) {
  return (
    <NotePaper
      size="page"
      tone={tone}
      className={`py-9 pr-5 sm:pr-8 md:py-12 md:pr-12 ${sheetFrame}`}
    >
      {children}
    </NotePaper>
  )
}

interface StorySheetProps {
  story: Story
  /** The words the story was written with. */
  words: Word[]
  /** Every word of the notebook, for marking typed answers. */
  pool: Word[]
  /** Asks for a new story with the words due next. */
  onAnother: () => void
}

/** What the check found, kept once the answers are checked. */
interface Checked {
  /** One per gap, in the order of `blanksOf`. */
  grades: TypedGrade[]
  /** What was typed in each gap, trimmed. */
  given: string[]
  /** For each gap, whether a hint was used on it. */
  hinted: boolean[]
  /** The answers sent to the server, one per gap. */
  answers: RecordedAnswer[]
}

/**
 * The story with a box in each gap, then, once checked, the whole passage with the words in
 * place (tap one for its meaning), each word with how it went and when it comes back, and the
 * comprehension questions. Each gap is sent as one answer as soon as the story is checked.
 *
 * How long a gap took is the time the learner spent in its box, not since the story appeared:
 * reading the passage first is part of the exercise, and it would make every gap look slow.
 */
export function StorySheet({ story, words, pool, onAnother }: StorySheetProps) {
  const blanks = blanksOf(story, words)
  const [drafts, setDrafts] = useState<string[]>(() => blanks.map(() => ''))
  const [checked, setChecked] = useState<Checked | null>(null)
  const [saving, setSaving] = useState<'sending' | 'saved' | 'failed'>('sending')
  const [comebacks, setComebacks] = useState<Record<string, ReviewResult>>({})
  /** How many times "Hint" was pressed for each gap (see hints.ts). */
  const [hints, setHints] = useState<number[]>(() => blanks.map(() => 0))
  /** The gap the cursor is in, or was in last: the one "Hint" helps with. */
  const [lastGap, setLastGap] = useState<number | null>(null)
  /** What the latest hint said, for screen readers and as a reminder once typing starts. */
  const [hintNote, setHintNote] = useState('')

  /** Milliseconds spent in each box so far, and the box the focus is in, since when. */
  const spent = useRef<number[]>(blanks.map(() => 0))
  const focused = useRef<{ index: number; since: number } | null>(null)
  const boxes = useRef<Array<HTMLInputElement | null>>([])

  function enter(index: number) {
    focused.current = { index, since: Date.now() }
    setLastGap(index)
  }
  function leave() {
    const now = focused.current
    if (now) spent.current[now.index] = (spent.current[now.index] ?? 0) + Date.now() - now.since
    focused.current = null
  }

  function send(answers: RecordedAnswer[]) {
    setSaving('sending')
    deliver(answers).then(
      (results) => {
        setComebacks((known) => ({
          ...known,
          ...Object.fromEntries(results.map((result) => [result.wordId, result])),
        }))
        setSaving('saved')
      },
      () => setSaving('failed'),
    )
  }

  function check(event: FormEvent | MouseEvent) {
    event.preventDefault()
    if (checked) return
    leave()
    const answeredAt = new Date()
    const given = drafts.map((draft) => draft.trim())
    const grades = blanks.map((blank, index) =>
      gradeBlank(given[index] ?? '', blank.word, blank.answer, pool),
    )
    const hinted = blanks.map((_, index) => (hints[index] ?? 0) > 0)
    const answers = blanks.map((blank, index) =>
      recordAnswer(
        blank.word.id,
        STORY_KIND,
        grades[index] !== 'wrong',
        spent.current[index] ?? 0,
        answeredAt,
        // A hint caps a right gap at Hard, as a slip does (see hints.ts).
        grades[index] === 'close' || (grades[index] === 'exact' && hinted[index]!),
      ),
    )
    setChecked({ grades, given, hinted, answers })
    // This story has been answered: the next one with these words is a new one.
    forgetStory(words)
    send(answers)
  }

  /** Enter in a box goes to the next one; in the last, it checks (the form is sent). */
  function onKey(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key !== 'Enter' || index === blanks.length - 1) return
    event.preventDefault()
    boxes.current[index + 1]?.focus()
  }

  const blankAt = new Map(blanks.map((blank, index) => [blank.segment, index]))
  const empty = drafts.every((draft) => draft.trim() === '')
  /** The gap "Hint" helps with: the one the cursor is or was in, else the first empty one. */
  const hintGap =
    lastGap ??
    Math.max(
      0,
      drafts.findIndex((draft) => draft.trim() === ''),
    )
  const hintBlank = blanks[hintGap]
  const moreHints =
    hintBlank !== undefined && (hints[hintGap] ?? 0) < hintLevels(hintBlank.answer) - 1

  /** Shows one more step of the hint for `hintGap`, says so, and goes back to its box. */
  function giveHint() {
    if (!hintBlank || !moreHints) return
    const level = (hints[hintGap] ?? 0) + 1
    setHints((now) => now.map((count, at) => (at === hintGap ? level : count)))
    setHintNote(`Gap ${hintGap + 1} starts with ${hintAt(hintBlank.answer, level)}`)
    boxes.current[hintGap]?.focus()
  }

  if (!checked) {
    return (
      <Sheet>
        <p className="font-hand text-xl leading-none text-grape">fill in the gaps</p>
        <p className="mt-3 text-sm text-ink/70">
          Each gap is one of your words, or the key words of a phrase, in the form the sentence
          needs. The letters in the box are how it starts; “Hint” shows more of the gap you are in.
          Leave a gap empty if the word won’t come.
        </p>
        <form onSubmit={check} className="mt-6">
          <p className="text-lg leading-[2.6] wrap-anywhere md:text-xl md:leading-[2.6]">
            {story.segments.map((segment, place) => {
              const index = blankAt.get(place)
              if (segment.type === 'text') return <span key={place}>{segment.text}</span>
              if (index === undefined) return null
              const hint = hintAt(segment.answer, hints[index] ?? 0)
              const draft = drafts[index] ?? ''
              return (
                <input
                  key={place}
                  ref={(element) => {
                    boxes.current[index] = element
                  }}
                  type="text"
                  aria-label={`Gap ${index + 1} of ${blanks.length}`}
                  placeholder={hint}
                  value={draft}
                  onChange={(event) =>
                    setDrafts((now) =>
                      now.map((one, at) => (at === index ? event.target.value : one)),
                    )
                  }
                  onFocus={() => enter(index)}
                  onBlur={leave}
                  onKeyDown={(event) => onKey(event, index)}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  // Grows with what is typed, so the box gives away nothing of the word's length.
                  style={{ width: `${Math.max(draft.length, hint.length, 7) + 2}ch` }}
                  className="mx-0.5 inline-block min-h-10 max-w-full rounded-xl bg-white px-2.5 py-1 align-baseline text-base text-ink ring-1 ring-ink/20 transition-shadow placeholder:text-ink-soft/70 focus:ring-2 focus:ring-grape focus:outline-none"
                />
              )
            })}
          </p>
          {/* Always in the page, so screen readers announce each new hint. */}
          <p aria-live="polite" className={hintNote ? 'mt-4 text-sm text-ink/70' : undefined}>
            {hintNote}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="submit" disabled={empty} className={`${primaryButton} min-h-11`}>
              Check answers
            </button>
            <HintButton
              label={`Hint: show more of gap ${hintGap + 1}`}
              disabled={!moreHints}
              onHint={giveHint}
            />
            {/* Like "I don't know" on the other questions: every gap left empty counts as wrong. */}
            {empty && (
              <button type="button" onClick={check} className={`${quietButton} min-h-11`}>
                Show the words
              </button>
            )}
          </div>
        </form>
      </Sheet>
    )
  }

  const right = checked.grades.filter((grade) => grade !== 'wrong').length

  return (
    <Sheet>
      <div aria-live="polite">
        <p className="font-hand text-xl leading-none text-grape">your story</p>
        <h2 className="mt-3 font-display text-2xl tracking-tight sm:text-3xl">
          {right} of {blanks.length} right
        </h2>
      </div>

      <section aria-label="The story" className="mt-5">
        <p className="text-lg leading-loose wrap-anywhere md:text-xl">
          {story.segments.map((segment, place) => {
            const index = blankAt.get(place)
            if (segment.type === 'text') return <span key={place}>{segment.text}</span>
            if (index === undefined) return null
            return (
              <WordInPassage
                key={place}
                blank={blanks[index]!}
                grade={checked.grades[index]!}
                given={checked.given[index]!}
              />
            )
          })}
        </p>
        <p className="mt-2 text-sm text-ink/70">Tap a word to see its meaning.</p>
      </section>

      <section aria-labelledby="story-words" className="mt-8">
        <h3 id="story-words" className="font-hand text-xl leading-none text-grape">
          words in this story
        </h3>
        <ul className="mt-3 grid gap-2.5">
          {blanks.map((blank, index) => (
            <WordResult
              key={blank.segment}
              blank={blank}
              grade={checked.grades[index]!}
              given={checked.given[index]!}
              hinted={checked.hinted[index]!}
              comeback={comebacks[blank.word.id]}
            />
          ))}
        </ul>
      </section>

      {story.questions.length > 0 && (
        <section aria-labelledby="story-questions" className="mt-8">
          <h3 id="story-questions" className="font-hand text-xl leading-none text-grape">
            did you follow the story?
          </h3>
          <p className="mt-1 text-sm text-ink/70">
            Just for you: these don’t count in your review.
          </p>
          <div className="mt-3 grid gap-5">
            {story.questions.map((question, index) => (
              <Comprehension key={index} question={question} />
            ))}
          </div>
        </section>
      )}

      {/* Quiet: the answers are kept until they are saved. */}
      <div aria-live="polite" className="mt-8 text-sm text-ink-soft">
        {saving === 'sending' && <p>Saving your progress…</p>}
        {saving === 'saved' && <p>Progress saved.</p>}
        {saving === 'failed' && (
          <p className="flex flex-wrap items-center gap-x-2">
            Couldn’t save your progress.
            <button
              type="button"
              onClick={() => send(checked.answers)}
              className="min-h-11 rounded-full px-2 font-medium text-grape underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
            >
              Retry
            </button>
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        {/* Not while saving: the server would still count these words as due, and the next
            story would be about them again. */}
        <button
          type="button"
          onClick={onAnother}
          disabled={saving === 'sending'}
          className={`${primaryButton} min-h-11`}
        >
          Another story
        </button>
        <Link to={paths.review} className={`${quietButton} min-h-11`}>
          Go to your review
        </Link>
      </div>
    </Sheet>
  )
}

/** The look of a word in the checked passage: green when right, yellow for a slip, red when wrong. */
const GRADE_LOOK: Record<TypedGrade, string> = {
  exact: `bg-[#e3f6ea] ${rightText}`,
  close: 'bg-[#ffe7a3] text-ink',
  wrong: `bg-[#fde3e3] ${wrongText}`,
}

/** What a gap's mark says to a screen reader, after the word. */
function gradeLabel(grade: TypedGrade, given: string): string {
  if (grade === 'exact') return 'right'
  if (grade === 'close') return `right, but you wrote ${given}`
  return given === '' ? 'left empty' : `you wrote ${given}`
}

/**
 * One word in the checked passage, marked by how it went. A tap (or Enter) shows its
 * Vietnamese meaning under it, and so does pointing at it.
 */
function WordInPassage({
  blank,
  grade,
  given,
}: {
  blank: Blank
  grade: TypedGrade
  given: string
}) {
  const [pinned, setPinned] = useState(false)
  const [hovered, setHovered] = useState(false)
  const open = pinned || hovered

  return (
    <span
      className="relative inline-block"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setPinned((now) => !now)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setPinned(false)
        }}
        className={`rounded-lg px-1.5 font-semibold underline decoration-dotted decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${GRADE_LOOK[grade]}`}
      >
        {blank.answer}
        <span className="sr-only"> ({gradeLabel(grade, given)})</span>
      </button>
      {open && (
        <span className="absolute top-full left-0 z-10 mt-1 w-max max-w-64 rounded-xl bg-ink px-3 py-2 text-sm leading-snug font-normal whitespace-normal text-white shadow-lg">
          {blank.word.meaning}
        </span>
      )}
    </span>
  )
}

/** One word of the story in the list after the check: how it went, and when it comes back. */
function WordResult({
  blank,
  grade,
  given,
  hinted,
  comeback,
}: {
  blank: Blank
  grade: TypedGrade
  given: string
  /** True when a hint was used on this gap. */
  hinted: boolean
  comeback: ReviewResult | undefined
}) {
  const { word } = blank
  const verdict =
    grade === 'exact'
      ? hinted
        ? 'Right, with a hint'
        : null
      : grade === 'close'
        ? `Almost: you wrote “${given}”`
        : given === ''
          ? 'Left empty'
          : `You wrote “${given}”`

  return (
    <li className="rounded-2xl bg-white/75 px-4 py-3 ring-1 ring-ink/10">
      <div className="flex flex-wrap items-center gap-x-2">
        <span
          aria-hidden
          className={grade === 'wrong' ? wrongText : grade === 'close' ? 'text-ink/70' : rightText}
        >
          {grade === 'wrong' ? '✕' : '✓'}
        </span>
        <span className="font-display text-lg tracking-tight wrap-anywhere">
          <Link to={paths.word(word.id)} className="hover:text-grape hover:underline">
            <TermWithKeyWords word={word} />
          </Link>
        </span>
        <SpeakButton text={word.term} />
        {comeback && (
          <span className="ml-auto text-sm text-ink/70">Back {timeUntil(comeback.due)}</span>
        )}
      </div>
      <p className="mt-0.5 wrap-anywhere whitespace-pre-line">{word.meaning}</p>
      {verdict && (
        <p className={`mt-1 text-sm ${grade === 'wrong' ? wrongText : 'text-ink/75'}`}>{verdict}</p>
      )}
    </li>
  )
}

/** One comprehension question: pick an answer, see whether it was right. Never saved. */
function Comprehension({ question }: { question: ComprehensionQuestion }) {
  const [picked, setPicked] = useState<number | null>(null)
  const answered = picked !== null

  return (
    <div>
      <p className="font-medium">{question.question}</p>
      <ul aria-label="Answers" className="mt-2 grid gap-2">
        {question.options.map((option, index) => {
          const look = !answered
            ? 'bg-white ring-1 ring-ink/10 hover:ring-grape/50'
            : index === question.answer
              ? `bg-[#e3f6ea] ring-2 ring-[#1d7a50] ${rightText}`
              : index === picked
                ? `bg-[#fde3e3] ring-2 ring-[#b3261e] ${wrongText}`
                : 'bg-white/60 text-ink/60 ring-1 ring-ink/10'
          return (
            // The options never change order, so their place is a safe key.
            <li key={index}>
              <button
                type="button"
                disabled={answered}
                onClick={() => setPicked(index)}
                className={`flex min-h-11 w-full items-center rounded-2xl px-4 py-2 text-left transition-[box-shadow,background-color] duration-200 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:cursor-default ${look}`}
              >
                {option}
              </button>
            </li>
          )
        })}
      </ul>
      <div aria-live="polite">
        {answered && (
          <p
            className={`mt-2 text-sm font-medium ${picked === question.answer ? rightText : wrongText}`}
          >
            {picked === question.answer
              ? 'Right!'
              : `Not quite: it was “${question.options[question.answer]}”`}
          </p>
        )}
      </div>
    </div>
  )
}
