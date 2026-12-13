import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { paths } from '../../routes.ts'
import { timeUntil, type ReviewResult } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { GoalNote } from './GoalNote.tsx'
import { MissedLink } from './MissedLink.tsx'
import { sheetFrame } from './QuestionCard.tsx'

interface SummaryProps {
  /** How many words the review held. */
  total: number
  /** The words answered wrongly at least once, in the order they were first missed. */
  missed: Word[]
  /** The words of this round. */
  round: Word[]
  /** Word id → when the server will ask it again, for the words it has answered about. */
  comebacks: Record<string, ReviewResult>
  /** True while answers are still on their way to the server. */
  saving: boolean
  /** Starts the same review again. */
  onRestart: () => void
  /** Starts a review of the missed words only. */
  onRetryMissed: () => void
  /**
   * The `topic` of the review, for the offer to review the words missed this week; undefined
   * leaves the offer out (in a review of missed words, say).
   */
  missedTopic?: string | null
}

/**
 * When a group of words comes back, in a few words: "in 4 days", "in 2–5 days", or
 * "in 20 hours to 3 days". Null when none of them is known.
 */
function comebackSpan(dues: string[], now: number = Date.now()): string | null {
  const times = dues.map((due) => new Date(due).getTime()).filter(Number.isFinite)
  if (times.length === 0) return null
  const first = timeUntil(new Date(Math.min(...times)), now)
  const last = timeUntil(new Date(Math.max(...times)), now)
  if (first === last) return first

  const a = /^in (\d+) (\w+?)s?$/.exec(first)
  const b = /^in (\d+) (\w+?)s?$/.exec(last)
  if (a && b && a[2] === b[2]) return `in ${a[1]}–${b[1]} ${b[2]}${b[2] === 'min' ? '' : 's'}`
  return `${first} to ${last.replace(/^in /, '')}`
}

/**
 * Shown when every word has been answered correctly: how many were right the first time, the words
 * that were not (each a link to its page, with when it comes back), when the others come
 * back, today's progress towards the daily goal, and the ways to go on.
 */
export function Summary({
  total,
  missed,
  round,
  comebacks,
  saving,
  onRestart,
  onRetryMissed,
  missedTopic,
}: SummaryProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const firstTime = total - missed.length
  const missedIds = new Set(missed.map((word) => word.id))
  const others = round.filter((word) => !missedIds.has(word.id))
  const othersBack = comebackSpan(others.flatMap((word) => comebacks[word.id]?.due ?? []))

  // The last question's buttons have gone; start keyboard and screen-reader users at the result.
  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <NotePaper
      size="page"
      tone="bg-butter"
      className={`py-9 pr-5 sm:pr-8 md:py-12 md:pr-12 ${sheetFrame}`}
    >
      <p className="origin-left -rotate-2 font-hand text-2xl leading-none text-grape">all done!</p>
      <h2
        ref={heading}
        tabIndex={-1}
        className="mt-3 font-display text-2xl tracking-tight focus:outline-none sm:text-3xl"
      >
        {missed.length === 0
          ? total === 1
            ? 'You got it right'
            : `You got all ${total} words right`
          : `${firstTime} of ${countLabel(total)} right the first time`}
      </h2>

      {missed.length === 0 ? (
        <p className="mt-3 text-ink/80">Not one wrong answer.</p>
      ) : (
        <>
          <p id="missed-title" className="mt-3 text-ink/80">
            {missed.length === 1 ? 'This one' : 'These'} took more than one try:
          </p>
          <ul aria-labelledby="missed-title" className="mt-2 flex flex-col gap-1">
            {missed.map((word) => (
              <li key={word.id}>
                <Link
                  to={paths.word(word.id)}
                  className="group -mx-3 flex min-h-11 flex-wrap items-baseline gap-x-3 rounded-xl px-3 py-2 transition-colors duration-200 hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-grape"
                >
                  <span className="font-medium wrap-anywhere group-hover:text-grape">
                    {word.term}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink/70">
                    {word.meaning}
                  </span>
                  {comebacks[word.id] && (
                    <span className="shrink-0 text-sm text-grape">
                      again {timeUntil(comebacks[word.id]!.due)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Always in the page, so screen readers hear the times once they are known. */}
      <p aria-live="polite" className="mt-4 text-sm text-ink/70">
        {saving
          ? 'Saving your progress…'
          : othersBack &&
            (others.length === 1 && missed.length === 0
              ? `This word comes back ${othersBack}.`
              : `${missed.length === 0 ? 'They come' : others.length === 1 ? 'The other one comes' : 'The others come'} back ${othersBack}.`)}
      </p>

      {/* Today's count includes this review only once its answers are saved. */}
      {!saving && <GoalNote />}

      <div className="mt-7 flex flex-wrap gap-3">
        {missed.length > 0 && (
          <button type="button" onClick={onRetryMissed} className={`${primaryButton} min-h-11`}>
            {missed.length === 1 ? 'Practise that word' : `Practise those ${missed.length} words`}
          </button>
        )}
        <button
          type="button"
          onClick={onRestart}
          className={`${missed.length > 0 ? quietButton : primaryButton} min-h-11`}
        >
          Start again
        </button>
      </div>
      {missedTopic !== undefined && <MissedLink topic={missedTopic} ready={!saving} />}
    </NotePaper>
  )
}
