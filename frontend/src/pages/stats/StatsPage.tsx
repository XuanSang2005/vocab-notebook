import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { progressApi } from '../../api/progress.ts'
import { useLoad } from '../../api/useLoad.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton } from '../../components/styles.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { dayName, type Progress, type ProgressStats } from '../../types/progress.ts'
import { Accuracy } from './Accuracy.tsx'
import { ActivityCalendar, CalendarLegend } from './ActivityCalendar.tsx'
import { Card, Figure } from './Card.tsx'
import { HardestWords } from './HardestWords.tsx'
import { Hero } from './Hero.tsx'
import { calendarTotals } from './stats.ts'
import { WeeklyAdded } from './WeeklyAdded.tsx'

/**
 * The statistics page, at /app/stats: how big the notebook is and where its words stand in
 * spaced repetition (the top band), how much the learner has reviewed (a calendar of the last
 * 12 weeks), how often they are right, how many words they add each week and which words give
 * them the most trouble. From GET /api/progress/stats, plus the streak from GET /api/progress
 * (left out quietly when that one fails).
 */
export function StatsPage() {
  usePageTitle('Statistics')
  const { data: stats, error, reload } = useLoad('stats', () => progressApi.stats())
  const { data: progress } = useLoad('progress', () => progressApi.get())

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
    content = <StatsCards stats={stats} progress={progress} />
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      {!(stats && stats.totals.words > 0 && !error) && <PageTitle />}
      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>
      {content}
    </div>
  )
}

/** The page's heading on its own, while there is nothing to put beside it. */
function PageTitle() {
  return (
    <header className="mb-3 flex flex-col items-center text-center">
      <p className="-rotate-2 font-hand text-2xl leading-none text-grape">how it’s going</p>
      <h1 className="mt-2 font-display text-4xl leading-[1.05] font-[380] tracking-[-0.03em] sm:text-5xl">
        Statistics
      </h1>
    </header>
  )
}

/** Every card of the page, for a notebook with at least one word. */
function StatsCards({ stats, progress }: { stats: ProgressStats; progress?: Progress }) {
  const { totals, days, accuracy, wordsAdded, hardest } = stats
  const calendar = calendarTotals(days)
  const addedThisWeek = wordsAdded.at(-1)?.added ?? 0

  return (
    <div className="flex flex-col gap-5">
      <Hero stats={stats} studied={calendar.studied} progress={progress} />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          title="Reviews, last 12 weeks"
          titleId="calendar-title"
          aside={<CalendarLegend />}
          className="lg:col-span-2"
          order={2}
        >
          {totals.answers === 0 && (
            <p className="mb-3 text-sm text-ink-soft">
              Review some words and the calendar fills in, one square per day.
            </p>
          )}
          <ActivityCalendar days={days} />
          <dl className="mt-5 grid grid-cols-3 divide-x divide-ink/10 border-t border-ink/10 pt-4">
            <Figure label="Words reviewed" value={calendar.reviewed.toLocaleString('en-GB')} />
            <Figure label="Answers" value={calendar.answers.toLocaleString('en-GB')} />
            <Figure
              label={
                calendar.busiest ? `Busiest day, ${dayName(calendar.busiest.date)}` : 'Busiest day'
              }
              value={calendar.busiest ? countLabel(calendar.busiest.reviewed) : '–'}
            />
          </dl>
        </Card>

        <Card title="Right answers" titleId="accuracy-title" order={3}>
          {accuracy.overall.answers === 0 ? (
            <p className="text-sm text-ink-soft">
              No answers yet. Take a review to see how you do.
            </p>
          ) : (
            <Accuracy recent={accuracy.last30Days} overall={accuracy.overall} />
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title="Words added each week"
          titleId="added-title"
          aside={
            addedThisWeek > 0 && (
              <span className="rounded-full bg-lilac px-2.5 py-1 text-xs font-medium text-grape">
                +{addedThisWeek} this week
              </span>
            )
          }
          order={4}
        >
          <WeeklyAdded weeks={wordsAdded} />
        </Card>

        <Card
          title="Hardest words"
          titleId="hardest-title"
          order={5}
          aside={
            <Link
              to={paths.missed}
              className="inline-flex min-h-11 items-center rounded-full text-sm font-medium text-grape underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-grape"
            >
              All missed words
            </Link>
          }
        >
          {hardest.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 py-6 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-mint">
                <svg viewBox="0 0 16 16" className="size-6 fill-none stroke-leaf-deep stroke-2">
                  <path d="M3 8.5l3.2 3L13 4.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <p className="max-w-xs text-sm text-ink-soft">
                No trouble so far. Words you miss in a review will show up here.
              </p>
            </div>
          ) : (
            <HardestWords words={hardest} />
          )}
        </Card>
      </div>
    </div>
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
  const block = 'animate-pulse rounded-[1.75rem] bg-white/70 ring-1 ring-ink/10'
  return (
    <div aria-hidden className="flex flex-col gap-5">
      <div className={`h-80 ${block}`} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className={`h-96 lg:col-span-2 ${block}`} />
        <div className={`h-96 ${block}`} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className={`h-64 ${block}`} />
        <div className={`h-64 ${block}`} />
      </div>
    </div>
  )
}
