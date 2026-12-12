import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { progressApi } from '../../api/progress.ts'
import { useLoad } from '../../api/useLoad.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton } from '../../components/styles.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import type { AnswerCount, HardWord, ProgressStats } from '../../types/progress.ts'
import { ActivityCalendar } from './ActivityCalendar.tsx'
import { MasteryChart } from './MasteryChart.tsx'
import { percentRight } from './stats.ts'
import { WeeklyAdded } from './WeeklyAdded.tsx'

/**
 * The statistics page, at /app/stats: how much the learner has reviewed (a calendar of the
 * last 12 weeks), how often they are right, where their words stand in spaced repetition,
 * how many words they add each week and which words give them the most trouble.
 * From GET /api/progress/stats.
 */
export function StatsPage() {
  usePageTitle('Statistics')
  const { data: stats, error, reload } = useLoad('stats', () => progressApi.stats())

  let content: ReactNode
  let status = ''
  if (error) {
    content = (
      <FailedState title="Your statistics did not load" message={error.message} onRetry={reload} />
    )
  } else if (stats === undefined) {
    content = <LoadingCards />
    status = 'Loading your statistics…'
  } else if (stats.totals.words === 0) {
    content = <NothingYet />
    status = 'No words yet, so nothing to count.'
  } else {
    content = <StatsCards stats={stats} />
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
      <header className="flex flex-col items-center text-center">
        <p className="-rotate-2 font-hand text-2xl leading-none text-grape">how it’s going</p>
        <h1 className="mt-2 font-display text-4xl leading-[1.05] font-[380] tracking-[-0.03em] sm:text-5xl">
          Statistics
        </h1>
      </header>
      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>
      {content}
    </div>
  )
}

/** Every card of the page, for a notebook with at least one word. */
function StatsCards({ stats }: { stats: ProgressStats }) {
  const { totals, days, accuracy, mastery, wordsAdded, hardest } = stats
  const daysStudied = days.filter((day) => day.reviewed > 0).length

  return (
    <div className="flex flex-col gap-5">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
        <Tile label="Words" value={totals.words} />
        <Tile label="Topics" value={totals.topics} />
        <Tile label="Answers given" value={totals.answers} />
        <Tile label="Days studied, last 12 weeks" value={daysStudied} />
      </dl>

      <Card title="Reviews, last 12 weeks" titleId="calendar-title">
        {totals.answers === 0 && (
          <p className="mb-3 text-sm text-ink-soft">
            Review some words and the calendar fills in, one square per day.
          </p>
        )}
        <ActivityCalendar days={days} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Where your words stand" titleId="mastery-title">
          <MasteryChart mastery={mastery} />
        </Card>

        <Card title="Right answers" titleId="accuracy-title">
          {accuracy.overall.answers === 0 ? (
            <p className="text-sm text-ink-soft">
              No answers yet. Take a review to see how you do.
            </p>
          ) : (
            <div className="flex flex-col gap-5">
              <Meter label="Last 30 days" count={accuracy.last30Days} />
              <Meter label="All time" count={accuracy.overall} />
            </div>
          )}
        </Card>

        <Card title="Words added each week" titleId="added-title">
          <WeeklyAdded weeks={wordsAdded} />
        </Card>

        <Card title="Hardest words" titleId="hardest-title">
          {hardest.length === 0 ? (
            <p className="text-sm text-ink-soft">
              No trouble so far. Words you miss in a review will show up here.
            </p>
          ) : (
            <HardestWords words={hardest} />
          )}
        </Card>
      </div>
    </div>
  )
}

/** One big number with its name, in the row at the top. */
function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col-reverse rounded-3xl bg-white/70 px-5 py-4 ring-1 ring-ink/10">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="font-display text-3xl tracking-tight">{value.toLocaleString('en-GB')}</dd>
    </div>
  )
}

/** A white card with a title, holding one chart or list. */
function Card({
  title,
  titleId,
  children,
}: {
  title: string
  titleId: string
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-3xl bg-white/80 p-5 ring-1 ring-ink/10 sm:p-6"
    >
      <h2 id={titleId} className="mb-4 font-display text-xl tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** The share of right answers as a percentage and a bar, with the counts under it. */
function Meter({ label, count }: { label: string; count: AnswerCount }) {
  const percent = percentRight(count)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{label}</span>
        <span className="font-display text-2xl tracking-tight">
          {percent === null ? '–' : `${percent}%`}
        </span>
      </div>
      <div
        role="meter"
        aria-label={`${label}: right answers`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? 0}
        aria-valuetext={percent === null ? 'no answers' : `${percent}%`}
        className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink/5"
      >
        <div className="h-full rounded-full bg-leaf" style={{ width: `${percent ?? 0}%` }} />
      </div>
      <p className="mt-1 text-xs text-ink-soft">
        {count.answers === 0
          ? 'No answers in this time.'
          : `${count.correct.toLocaleString('en-GB')} of ${count.answers.toLocaleString('en-GB')} answers right`}
      </p>
    </div>
  )
}

/** The words that gave the most trouble, each a link to its page. */
function HardestWords({ words }: { words: HardWord[] }) {
  return (
    <ol className="-my-1 flex flex-col">
      {words.map((word) => {
        const missed = word.answers - word.correct
        const trouble = [
          word.lapses > 0 && `forgotten ${word.lapses === 1 ? 'once' : `${word.lapses} times`}`,
          missed > 0 && `${missed} of ${word.answers} wrong`,
        ]
          .filter(Boolean)
          .join(', ')
        return (
          <li key={word.id}>
            <Link
              to={paths.word(word.id)}
              className="group -mx-2 grid min-h-11 grid-cols-[1fr_auto] items-baseline gap-x-3 rounded-xl px-2 py-1.5 transition-colors duration-200 hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-grape"
            >
              <span className="font-medium wrap-anywhere group-hover:text-grape">{word.term}</span>
              <span className="text-xs text-coral-deep">{trouble}</span>
              <span className="col-span-2 truncate text-sm text-ink-soft">{word.meaning}</span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

/** Shown to a learner without any word yet: there is nothing to count. */
function NothingYet() {
  return (
    <NotePaper
      size="page"
      tone="bg-mint"
      className="mx-auto w-full max-w-2xl py-10 pr-6 shadow-[0_24px_44px_-28px_rgba(109,92,232,0.5)] sm:py-14 sm:pr-12"
    >
      <p className="origin-left -rotate-2 font-hand text-3xl text-grape">a clean page</p>
      <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
        Nothing to count yet
      </h2>
      <p className="mt-3 max-w-md text-ink/80">
        Add your first words and review them. Your calendar, right answers and progress will show up
        here.
      </p>
      <Link to={paths.notebook} className={`${primaryButton} mt-6 min-h-11`}>
        Go to your topics
      </Link>
    </NotePaper>
  )
}

/** The outlines of the cards, while the numbers load. Hidden from screen readers. */
function LoadingCards() {
  const bar = 'animate-pulse rounded-full bg-ink/10'
  return (
    <div aria-hidden className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
        {[0, 1, 2, 3].map((tile) => (
          <div key={tile} className="rounded-3xl bg-white/70 px-5 py-4 ring-1 ring-ink/10">
            <div className={`h-8 w-14 ${bar}`} />
            <div className={`mt-2 h-4 w-20 ${bar}`} />
          </div>
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-3xl bg-white/70 ring-1 ring-ink/10" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="h-48 animate-pulse rounded-3xl bg-white/70 ring-1 ring-ink/10" />
        <div className="h-48 animate-pulse rounded-3xl bg-white/70 ring-1 ring-ink/10" />
      </div>
    </div>
  )
}
