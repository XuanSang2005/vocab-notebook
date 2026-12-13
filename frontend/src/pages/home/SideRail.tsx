import { useState } from 'react'
import { Link } from 'react-router'
import { PeekingMascot } from '../../components/PeekingMascot.tsx'
import { quietButton } from '../../components/styles.ts'
import { paths } from '../../routes.ts'
import { TOPIC_TONES, type Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { DueToday } from './DueToday.tsx'
import { GoalPanel } from './GoalPanel.tsx'

/** How many of the newest words are listed. */
const RECENT_SIZE = 5

interface SideRailProps {
  /** Every word, newest first. */
  words: Word[]
  topics: Topic[]
}

/**
 * The column beside the topics: what is due for review today, the daily goal and streak, a
 * quick-recall card that quizzes one word at a time, and the words added most recently.
 */
export function SideRail({ words, topics }: SideRailProps) {
  const topicsById = new Map(topics.map((topic) => [topic.id, topic]))
  const topicOf = (word: Word) => (word.topicId ? topicsById.get(word.topicId) : undefined)

  return (
    <aside aria-label="Practice" className="flex flex-col gap-6">
      <DueToday />
      {/* A goal means nothing before there is a word to review. */}
      {words.length > 0 && <GoalPanel />}
      <RecallCard words={words} topicOf={topicOf} />

      {words.length > 0 && (
        <section
          aria-labelledby="recent-title"
          className="rounded-3xl bg-white/70 p-5 ring-1 ring-ink/10"
        >
          <h2 id="recent-title" className="text-sm font-medium text-ink-soft">
            Recently added
          </h2>
          <ul className="mt-2 -mb-1.5">
            {words.slice(0, RECENT_SIZE).map((word) => {
              const topic = topicOf(word)
              return (
                <li key={word.id}>
                  <Link
                    to={paths.word(word.id)}
                    className="group -mx-2 flex min-h-11 items-center gap-3 rounded-xl px-2 transition-colors duration-200 hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-grape"
                  >
                    <span
                      aria-hidden
                      className={`size-2.5 shrink-0 rounded-full ring-1 ring-ink/15 ${topic ? TOPIC_TONES[topic.color] : 'bg-white'}`}
                    />
                    <span className="min-w-0 flex-1 truncate group-hover:text-grape">
                      {word.term}
                    </span>
                    <span className="max-w-24 shrink-0 truncate text-xs text-ink-soft">
                      {topic ? topic.name : 'Unsorted'}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </aside>
  )
}

interface RecallCardProps {
  words: Word[]
  topicOf: (word: Word) => Topic | undefined
}

/**
 * "Do you remember?": shows one word picked at random; the meaning stays hidden until the
 * user asks for it. A small mascot watches from the top edge.
 */
function RecallCard({ words, topicOf }: RecallCardProps) {
  // A number that picks the word. Kept apart from the list, so the choice survives the list
  // being loaded again (for example after a word is added).
  const [pick, setPick] = useState(() => Math.floor(Math.random() * 1_000_000))
  const [revealed, setRevealed] = useState(false)

  const word = words.length > 0 ? words[pick % words.length] : undefined
  const topic = word ? topicOf(word) : undefined

  function showAnother() {
    setRevealed(false)
    // Step by a random amount that can never land on the same word.
    setPick((current) => current + 1 + Math.floor(Math.random() * (words.length - 1)))
  }

  return (
    <section aria-labelledby="recall-title" className="relative mt-12">
      <PeekingMascot happy={revealed} className="absolute right-6 bottom-full w-24" />

      <div className="rounded-3xl bg-white p-5 shadow-[0_24px_44px_-30px_rgba(109,92,232,0.55)] ring-1 ring-ink/10">
        <h2 id="recall-title" className="font-hand text-2xl leading-none text-grape">
          do you remember?
        </h2>

        {word ? (
          <>
            <p className="mt-3 font-display text-[1.7rem] leading-tight tracking-tight wrap-anywhere">
              {word.term}
            </p>
            {topic && <p className="mt-1 text-xs text-ink-soft">{topic.name}</p>}

            {/* Always in the page, so screen readers announce the meaning when it appears. */}
            <div aria-live="polite" className="mt-3 min-h-12">
              {revealed ? (
                <>
                  <p className="leading-snug wrap-anywhere">{word.meaning}</p>
                  {word.example && (
                    <p className="mt-1.5 font-hand text-xl leading-tight wrap-anywhere text-grape">
                      {word.example}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-ink-soft">Say what it means, then check.</p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {!revealed && (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
                >
                  Show meaning
                </button>
              )}
              {words.length > 1 && (
                <button
                  type="button"
                  onClick={showAnother}
                  className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
                >
                  Another word
                </button>
              )}
            </div>
          </>
        ) : (
          <p className="mt-3 text-ink-soft">
            Add a word and it will turn up here, so you can test yourself.
          </p>
        )}

        {word && (
          <Link
            to={paths.review}
            className="mt-4 flex min-h-11 items-center justify-between gap-3 border-t border-ink/10 pt-3 text-sm font-medium text-grape transition-colors duration-200 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
          >
            Test yourself on your words
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-4 fill-none stroke-current stroke-[1.75]"
            >
              <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        )}
      </div>
    </section>
  )
}
