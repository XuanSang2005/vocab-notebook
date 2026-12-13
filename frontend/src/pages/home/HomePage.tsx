import { useRef, useState, type ReactNode } from 'react'
import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { useWordsChanged } from '../../components/import-export/wordsChanged.ts'
import { useWordSaved } from '../../components/newWord.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { TopicDialog } from '../../components/TopicDialog.tsx'
import { countLabel, filterWords } from '../../components/word-list/filters.ts'
import { FailedState, LoadingState } from '../../components/word-list/States.tsx'
import { SearchBox } from '../../components/word-list/Toolbar.tsx'
import { useFilters } from '../../components/word-list/useFilters.ts'
import { WordRow, WordRows } from '../../components/word-list/WordRow.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { TOPIC_TONES, type Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { SideRail } from './SideRail.tsx'
import { TopicCard } from './TopicCard.tsx'

/** How many of a topic's newest terms are shown on its card. */
const PREVIEW_SIZE = 4

/** "1 topic", "3 topics". */
const topicsLabel = (count: number) => (count === 1 ? '1 topic' : `${count} topics`)

/** The newest terms among `words` (which come newest first) that pass `belongs`. */
function newestTerms(words: Word[], belongs: (word: Word) => boolean): string[] {
  return words
    .filter(belongs)
    .slice(0, PREVIEW_SIZE)
    .map((word) => word.term)
}

/**
 * The notebook's front page, at /app: the user's topics as a shelf of coloured cards, each
 * leading to the words inside it. The search box on top looks through every topic at once.
 */
export function HomePage() {
  usePageTitle('Your topics')
  const wordsLoad = useLoad('words', () => wordsApi.list())
  const topicsLoad = useLoad('topics', () => topicsApi.list())
  const { filters, setQuery } = useFilters()
  const searchInput = useRef<HTMLInputElement>(null)
  /** True while the "New topic" pop-up is open. Words are added from inside a topic. */
  const [addingTopic, setAddingTopic] = useState(false)

  const words = wordsLoad.data
  const topics = topicsLoad.data
  const error = wordsLoad.error ?? topicsLoad.error
  const reload = () => {
    wordsLoad.reload()
    topicsLoad.reload()
  }
  // A word saved from the top bar's pop-up changes the topic cards, the search and the rail.
  useWordSaved(reload)
  // So do words imported from the account menu.
  useWordsChanged(reload)

  // Exactly one of these is drawn under the search box; `status` says the same in a few words.
  let content: ReactNode
  let status = ''
  const ready = words !== undefined && topics !== undefined
  const query = filters.query.trim()

  if (error) {
    content = <FailedState message={error.message} onRetry={reload} />
  } else if (!ready) {
    content = <LoadingState />
    status = 'Loading your notebook…'
  } else if (topics.length === 0 && words.length === 0) {
    content = <EmptyShelf onNewTopic={() => setAddingTopic(true)} />
    status = 'Your notebook is empty.'
  } else if (query !== '') {
    const matches = filterWords(words, { ...filters, tag: null })
    const topicsById = new Map(topics.map((topic) => [topic.id, topic]))
    status = `${countLabel(matches.length)} ${matches.length === 1 ? 'matches' : 'match'} “${query}”`
    content =
      matches.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
          <h2 className="font-display text-2xl tracking-tight">No words match</h2>
          <p className="mt-2 text-ink-soft">Nothing in any topic matches “{query}”.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              searchInput.current?.focus()
            }}
            className={`${quietButton} mt-6 min-h-11`}
          >
            Show all topics
          </button>
        </section>
      ) : (
        <WordRows>
          {matches.map((word) => {
            const topic = word.topicId ? topicsById.get(word.topicId) : undefined
            return (
              <WordRow
                key={word.id}
                word={word}
                topicName={topic ? topic.name : 'Unsorted'}
                tone={topic ? TOPIC_TONES[topic.color] : 'bg-white'}
              />
            )
          })}
        </WordRows>
      )
  } else {
    const unsorted = words.filter((word) => word.topicId === null)
    status = `${topicsLabel(topics.length)} · ${countLabel(words.length)}`
    content = (
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {topics.map((topic: Topic) => (
          <li key={topic.id}>
            <TopicCard
              to={paths.topic(topic.id)}
              name={topic.name}
              tone={TOPIC_TONES[topic.color]}
              wordCount={topic.wordCount}
              preview={newestTerms(words, (word) => word.topicId === topic.id)}
            />
          </li>
        ))}

        {/* Words that have not been put in a topic get a card of their own. */}
        {unsorted.length > 0 && (
          <li>
            <TopicCard
              to={paths.unsorted}
              name="Unsorted"
              tone="bg-white"
              wordCount={unsorted.length}
              preview={newestTerms(unsorted, () => true)}
            />
          </li>
        )}

        <li>
          <button
            type="button"
            onClick={() => setAddingTopic(true)}
            className="flex h-full min-h-44 w-full flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-ink/15 text-ink-soft transition-colors duration-200 hover:border-grape/50 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
          >
            <span aria-hidden className="text-3xl leading-none font-light">
              +
            </span>
            <span className="font-medium">New topic</span>
          </button>
        </li>
      </ul>
    )
  }

  const hasContent = ready && !error && (topics.length > 0 || words.length > 0)
  // The practice column sits beside the shelf. Search results take the full width instead.
  const showRail = hasContent && query === ''

  return (
    <div className="flex flex-col gap-6">
      {/* The top bar already says where we are, so the page opens with the search box.
          The heading stays for screen readers and for heading navigation. */}
      <h1 className="sr-only">Your topics</h1>

      {hasContent && (
        <SearchBox
          query={filters.query}
          onChange={setQuery}
          inputRef={searchInput}
          placeholder="Search all your words"
          className="mx-auto max-w-2xl"
        />
      )}

      {/* Above both columns, so the first topic card and the rail's first panel line up. */}
      <p
        role="status"
        aria-live="polite"
        className={hasContent ? '-mb-2 text-sm text-ink-soft' : 'sr-only'}
      >
        {status}
      </p>

      <div className={showRail ? 'grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]' : ''}>
        <div className="flex min-w-0 flex-col gap-6">{content}</div>

        {showRail && <SideRail words={words} topics={topics} />}
      </div>

      <TopicDialog open={addingTopic} onClose={() => setAddingTopic(false)} onSaved={reload} />
    </div>
  )
}

/** Shown when there is nothing at all yet: an invitation to make the first topic. */
function EmptyShelf({ onNewTopic }: { onNewTopic: () => void }) {
  return (
    <NotePaper
      size="page"
      tone="bg-butter"
      className="mx-auto w-full max-w-2xl py-10 pr-6 shadow-[0_24px_44px_-28px_rgba(109,92,232,0.5)] sm:py-14 sm:pr-12"
    >
      <p className="origin-left -rotate-2 font-hand text-3xl text-grape">page one</p>
      <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">Start with a topic</h2>
      <p className="mt-3 max-w-md text-ink/80">
        Words stick better in groups. Make a topic such as Travel or Food, then fill it with the
        words you meet.
      </p>
      <button type="button" onClick={onNewTopic} className={`${primaryButton} mt-6 min-h-11`}>
        Create your first topic
      </button>
    </NotePaper>
  )
}
