import { countLabel } from '../../components/word-list/filters.ts'
import type { ProgressStats } from '../../types/progress.ts'
import { shortDateOf } from './stats.ts'

/**
 * Words added per week for the last 12 weeks, as columns, this week last. Each column has its
 * count on top; screen readers hear "Week of 9 Mar: 3 words" for each.
 */
export function WeeklyAdded({ weeks }: { weeks: ProgressStats['wordsAdded'] }) {
  const most = Math.max(1, ...weeks.map((week) => week.added))

  return (
    <div>
      <ol className="flex h-36 items-end gap-1.5 border-b border-ink/15 sm:gap-2">
        {weeks.map((week, index) => (
          <li key={week.weekStart} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <span className="sr-only">
              {index === weeks.length - 1 ? 'This week' : `Week of ${shortDateOf(week.weekStart)}`}:{' '}
              {countLabel(week.added)}
            </span>
            <span aria-hidden className="mb-1 text-center text-[0.7rem] leading-none text-ink-soft">
              {week.added > 0 ? week.added : ''}
            </span>
            <span
              aria-hidden
              className={`w-full rounded-t-md ${index === weeks.length - 1 ? 'bg-grape' : 'bg-violet/60'}`}
              style={{ height: `${(week.added / most) * 80}%`, minHeight: week.added > 0 ? 3 : 0 }}
            />
          </li>
        ))}
      </ol>
      <div aria-hidden className="mt-1.5 flex justify-between text-[0.7rem] text-ink-soft">
        <span>{weeks.length > 0 && shortDateOf(weeks[0].weekStart)}</span>
        <span>This week</span>
      </div>
    </div>
  )
}
