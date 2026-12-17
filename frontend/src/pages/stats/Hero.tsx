import { daysLabel, type Progress, type ProgressStats } from '../../types/progress.ts'
import { MasteryChart } from './MasteryChart.tsx'
import { useCountUp } from './useCountUp.ts'

/**
 * The top band: the page heading with the streak stuck beside it like a sticker, the size of
 * the notebook in one big highlighted number with a handwritten note pointing at it, the
 * smaller counts in one strip, and where the words stand as a ring beside it all.
 */
export function Hero({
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
