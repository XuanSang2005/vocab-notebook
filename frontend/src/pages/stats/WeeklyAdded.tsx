import { countLabel } from '../../components/word-list/filters.ts'
import type { ProgressStats } from '../../types/progress.ts'
import { shortDateOf } from './stats.ts'

/**
 * Words added per week for the last 12 weeks, as rounded columns, this week last and in
 * grape. Each column has its count on top; screen readers hear "Week of 9 Mar: 3 words" for
 * each.
 */
export function WeeklyAdded({ weeks }: { weeks: ProgressStats['wordsAdded'] }) {
  const most = Math.max(1, ...weeks.map((week) => week.added))

  return (
    <div className="flex h-full flex-col">
      <ol className="flex min-h-40 flex-1 items-end gap-1.5 sm:gap-2.5">
        {weeks.map((week, index) => {
          const thisWeek = index === weeks.length - 1
          return (
            <li key={week.weekStart} className="flex h-full min-w-0 flex-1 flex-col justify-end">
              <span className="sr-only">
                {thisWeek ? 'This week' : `Week of ${shortDateOf(week.weekStart)}`}:{' '}
                {countLabel(week.added)}
              </span>
              <span
                aria-hidden
                className={`mb-1.5 text-center text-xs leading-none ${thisWeek ? 'font-medium text-grape' : 'text-ink-soft'}`}
              >
                {week.added > 0 ? week.added : ''}
              </span>
              <span
                aria-hidden
                className={`w-full rounded-full ${week.added === 0 ? 'bg-ink/[0.05]' : thisWeek ? 'bg-grape' : 'bg-violet/45'}`}
                // An empty week is a small dot on the floor, so the row still reads as 12 weeks.
                style={{ height: week.added > 0 ? `${Math.max((week.added / most) * 85, 6)}%` : 6 }}
              />
            </li>
          )
        })}
      </ol>
      <div aria-hidden className="mt-2 flex justify-between text-xs text-ink-soft">
        <span>{weeks.length > 0 && shortDateOf(weeks[0].weekStart)}</span>
        <span>This week</span>
      </div>
    </div>
  )
}
