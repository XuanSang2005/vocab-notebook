import type { AnswerCount } from '../../types/progress.ts'
import { percentRight } from './stats.ts'

/** The radius of the accuracy ring in its 120 × 120 drawing, and the length of its line. */
const RING_RADIUS = 50
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/**
 * How often the answers were right: a big ring for the last 30 days (or all time, when
 * there were no answers lately), and all time as a thin bar under it.
 */
export function Accuracy({ recent, overall }: { recent: AnswerCount; overall: AnswerCount }) {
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
