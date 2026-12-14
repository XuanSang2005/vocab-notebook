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
import {
  dayName,
  daysLabel,
  type AnswerCount,
  type HardWord,
  type Progress,
  type ProgressStats,
} from '../../types/progress.ts'
import { ActivityCalendar, CalendarLegend } from './ActivityCalendar.tsx'
import { MasteryChart } from './MasteryChart.tsx'
import { calendarTotals, percentRight } from './stats.ts'
import { useCountUp } from './useCountUp.ts'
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

/**
 * The top band: the page heading with the streak stuck beside it like a sticker, the size of
 * the notebook in one big highlighted number with a handwritten note pointing at it, the
 * smaller counts in one strip, and where the words stand as a ring beside it all.
 */
function Hero({
  stats,
  studied,
  progress,
}: {
  stats: ProgressStats
  studied: number
  progress?: Progress
}) {
  const { totals, mastery } = stats
  const words = useCountUp(totals.words)
  return (
    <section
      aria-labelledby="stats-title"
      className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-lilac/80 via-white to-peach/50 p-6 ring-1 ring-ink/10 motion-safe:animate-fade-up sm:p-9"
    >
      {/*
        Two soft glows of colour, then dotted paper, behind everything. Drawn as gradients
        rather than blurred circles: Safari does not clip a blurred child to rounded corners,
        so a blur would show as a square patch outside the corner.
      */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 rounded-[inherit]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 94% 0%, rgb(154 139 244 / 0.3), transparent 42%), ' +
            'radial-gradient(circle at 45% 115%, rgb(255 239 179 / 0.85), transparent 45%)',
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 rounded-[inherit] bg-[radial-gradient(circle,rgba(109,92,232,0.14)_1px,transparent_1.5px)] [mask-image:linear-gradient(to_bottom,black,transparent)] bg-[size:22px_22px]"
      />

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
        <div className="flex flex-col">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="-rotate-2 font-hand text-2xl leading-none text-grape">how it’s going</p>
              <h1
                id="stats-title"
                className="mt-1 font-display text-3xl leading-tight font-[380] tracking-[-0.03em] sm:text-4xl"
              >
                Statistics
              </h1>
            </div>
            {progress && <Streak progress={progress} />}
          </div>

          <dl className="flex flex-1 flex-col justify-between gap-8">
            <div className="mt-8 flex items-end gap-4 sm:gap-6">
              <div className="flex flex-col-reverse">
                <dt className="sr-only">words in your notebook</dt>
                <dd className="relative w-fit text-[6.5rem] sm:text-[8.5rem]">
                  {/* A stroke of highlighter behind the lower half of the number. */}
                  <span
                    aria-hidden
                    className="absolute inset-x-[-0.12em] bottom-[0.08em] h-[0.42em] origin-left -rotate-2 rounded-[0.2em] bg-butter motion-safe:animate-[highlight_0.9s_0.35s_var(--ease-soft)_both]"
                  />
                  <span
                    aria-hidden
                    className="relative block leading-[0.85] font-semibold tracking-[-0.05em] text-grape tabular-nums"
                  >
                    {words.toLocaleString('en-GB')}
                  </span>
                  <span className="sr-only">{totals.words.toLocaleString('en-GB')}</span>
                </dd>
              </div>
              <p aria-hidden className="relative mb-3 flex items-start gap-1 sm:mb-5">
                <svg
                  viewBox="0 0 48 32"
                  className="mt-3 h-7 w-11 shrink-0 fill-none stroke-grape/70 stroke-[1.6]"
                >
                  <path d="M46 6c-9-4-23-3-33 6S3 26 4 28" strokeLinecap="round" />
                  <path d="M1 20l3 8 7-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="-rotate-3 font-hand text-[1.7rem] leading-[1.05] text-ink/80">
                  words in your
                  <br />
                  notebook
                </span>
              </p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-ink/10 rounded-2xl bg-white/75 py-3.5 shadow-[0_10px_30px_-22px_rgba(50,44,82,0.5)] ring-1 ring-ink/5">
              <Fact label="Topics" value={totals.topics} />
              <Fact label="Answers given" value={totals.answers} />
              <Fact
                label="Days studied"
                value={studied}
                title="Days with a review, last 12 weeks"
              />
            </div>
          </dl>
        </div>

        <section
          aria-labelledby="mastery-title"
          className="rounded-[1.75rem] bg-white/65 p-5 shadow-[0_24px_50px_-36px_rgba(109,92,232,0.6)] ring-1 ring-white sm:p-7"
        >
          <h2 id="mastery-title" className="mb-5 font-display text-xl tracking-tight">
            Where your words stand
          </h2>
          <MasteryChart mastery={mastery} />
        </section>
      </div>
    </section>
  )
}

/** One of the counts in the strip under the big number. */
function Fact({ label, value, title }: { label: string; value: number; title?: string }) {
  return (
    <div title={title} className="flex flex-col-reverse px-4 sm:px-5">
      <dt className="text-xs text-ink-soft sm:text-sm">{label}</dt>
      <dd className="text-2xl leading-tight font-semibold tracking-tight tabular-nums sm:text-[1.75rem]">
        {value.toLocaleString('en-GB')}
      </dd>
    </div>
  )
}

/**
 * The streak as a sticker stuck beside the heading: a flame and "4 days in a row", the best
 * streak under it. Grey and inviting until the first day is done.
 */
function Streak({ progress }: { progress: Progress }) {
  const { streak, bestStreak } = progress
  const lit = streak > 0
  return (
    <p
      className={`flex shrink-0 rotate-3 items-center gap-2.5 rounded-2xl py-2 pr-4 pl-2.5 shadow-[0_12px_24px_-14px_rgba(226,103,63,0.55)] ring-1 transition-transform duration-300 ease-spring hover:rotate-0 ${lit ? 'bg-peach ring-coral/20' : 'bg-white/80 ring-ink/10'}`}
    >
      <span
        aria-hidden
        className={`flex size-9 items-center justify-center rounded-xl ${lit ? 'bg-white/70' : 'bg-ink/5'}`}
      >
        <svg
          viewBox="0 0 16 16"
          className={`size-5 ${lit ? 'fill-coral-deep' : 'fill-ink-soft/50'}`}
        >
          <path d="M8.6 1.2c.3 2.2-1 3.3-2.1 4.5C5.4 6.9 4.3 8.2 4.3 10a3.7 3.7 0 0 0 7.4 0c0-1.3-.6-2.3-1.2-3 .1 1-.3 1.8-1 2.1.4-2.8-.4-5.9-.9-7.9Z" />
        </svg>
      </span>
      {lit ? (
        <span className="flex flex-col leading-tight">
          <span>
            <span className="text-lg font-semibold tabular-nums">{daysLabel(streak)}</span> in a row
          </span>
          {bestStreak > streak && (
            <span className="text-xs text-ink-soft">
              <span className="sr-only">, </span>best {bestStreak}
            </span>
          )}
        </span>
      ) : (
        <span className="max-w-40 text-sm leading-snug text-ink-soft">
          Reach today’s goal to start a streak
          {bestStreak > 0 && ` · best ${bestStreak}`}
        </span>
      )}
    </p>
  )
}

/** A white card with a title (and an optional thing on its right), holding one chart or list. */
function Card({
  title,
  titleId,
  aside,
  className = '',
  order = 0,
  children,
}: {
  title: string
  titleId: string
  aside?: ReactNode
  className?: string
  /** Its place in the page: each card fades up a little after the one before it. */
  order?: number
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={titleId}
      style={{ animationDelay: `${order * 70}ms` }}
      className={`flex flex-col rounded-[1.75rem] bg-white/85 p-5 shadow-[0_18px_40px_-32px_rgba(50,44,82,0.45)] ring-1 ring-ink/10 motion-safe:animate-fade-up sm:p-7 ${className}`}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={titleId} className="font-display text-xl tracking-tight">
          {title}
        </h2>
        {aside}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  )
}

/** One total under the calendar: the number, and its name under it. */
function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse px-3 first:pl-0 last:pr-0 sm:px-5">
      <dt className="text-xs text-ink-soft sm:text-sm">{label}</dt>
      <dd className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</dd>
    </div>
  )
}

/** The radius of the accuracy ring in its 120 × 120 drawing, and the length of its line. */
const RING_RADIUS = 50
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/**
 * How often the answers were right: a big ring for the last 30 days (or all time, when
 * there were no answers lately), and all time as a thin bar under it.
 */
function Accuracy({ recent, overall }: { recent: AnswerCount; overall: AnswerCount }) {
  const percent = percentRight(recent)
  const shown = percent ?? 0
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <div
        role="meter"
        aria-label="Last 30 days: right answers"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={shown}
        aria-valuetext={percent === null ? 'no answers' : `${percent}%`}
        className="relative size-44"
      >
        <svg aria-hidden viewBox="0 0 120 120" className="size-full -rotate-90">
          <circle
            cx="60"
            cy="60"
            r={RING_RADIUS}
            className="fill-none stroke-ink/[0.06]"
            strokeWidth="11"
          />
          <circle
            cx="60"
            cy="60"
            r={RING_RADIUS}
            className="fill-none stroke-leaf transition-[stroke-dashoffset] duration-1000 ease-soft"
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - shown / 100)}
            opacity={shown === 0 ? 0 : 1}
          />
        </svg>
        <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-5xl leading-none font-semibold tracking-[-0.03em] tabular-nums">
            {percent === null ? '–' : percent}
            {percent !== null && <span className="ml-1 text-2xl text-ink-soft">%</span>}
          </span>
          <span className="mt-1 text-sm text-ink-soft">last 30 days</span>
        </div>
      </div>
      <p className="-mt-1 text-sm text-ink-soft">
        {recent.answers === 0
          ? 'No answers in the last 30 days.'
          : `${recent.correct.toLocaleString('en-GB')} of ${recent.answers.toLocaleString('en-GB')} answers right`}
      </p>
      <Meter label="All time" count={overall} />
    </div>
  )
}

/** The share of right answers as a percentage and a thin bar. */
function Meter({ label, count }: { label: string; count: AnswerCount }) {
  const percent = percentRight(count)
  return (
    <div className="w-full rounded-2xl bg-ink/[0.03] px-4 py-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-semibold tabular-nums">{percent === null ? '–' : `${percent}%`}</span>
      </div>
      <div
        role="meter"
        aria-label={`${label}: right answers`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? 0}
        aria-valuetext={percent === null ? 'no answers' : `${percent}%`}
        className="mt-2 h-2 overflow-hidden rounded-full bg-ink/[0.06]"
      >
        <div className="h-full rounded-full bg-leaf" style={{ width: `${percent ?? 0}%` }} />
      </div>
    </div>
  )
}

/** The words that gave the most trouble, hardest first, each a link to its page. */
function HardestWords({ words }: { words: HardWord[] }) {
  return (
    <ol className="-my-1 flex flex-col divide-y divide-ink/5">
      {words.map((word, index) => {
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
              className="group -mx-3 grid min-h-11 grid-cols-[2rem_1fr] items-center gap-x-3 rounded-2xl px-3 py-2.5 transition-colors duration-200 hover:bg-lilac/40 focus-visible:outline-2 focus-visible:outline-grape sm:grid-cols-[2rem_1fr_auto]"
            >
              <span aria-hidden className="font-hand text-2xl leading-none text-violet">
                {index + 1}
              </span>
              <span className="min-w-0">
                <span className="block font-medium wrap-anywhere group-hover:text-grape">
                  {word.term}
                </span>
                <span className="block truncate text-sm text-ink-soft">{word.meaning}</span>
              </span>
              <span className="col-start-2 mt-1.5 justify-self-start rounded-full bg-rose/70 px-2.5 py-1 text-xs text-blush-deep sm:col-start-auto sm:mt-0 sm:justify-self-end sm:whitespace-nowrap">
                {trouble}
              </span>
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
