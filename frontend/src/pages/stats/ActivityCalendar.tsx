import type { ReactNode } from 'react'
import { countLabel } from '../../components/word-list/filters.ts'
import { dayName, type StatsDay } from '../../types/progress.ts'
import { calendarSummary, calendarTotals, heatLevel, monthName, weeksOf } from './stats.ts'

/** The colour of each level of `heatLevel`, from an empty day to the busiest. */
const LEVEL_TONES = ['bg-ink/[0.05]', 'bg-lilac', 'bg-violet/55', 'bg-violet', 'bg-grape']

/** Row labels: only every other weekday, as there is no room for all seven. */
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']

/**
 * The last 12 weeks as a calendar: one column per week (Monday at the top), one square per
 * day, darker for more words reviewed. The squares stretch to fill the card. Pointing at a
 * square tells its day and count. Screen readers get one sentence that sums the squares up
 * instead of 84 of them.
 */
export function ActivityCalendar({ days }: { days: StatsDay[] }) {
  const busiest = calendarTotals(days).busiest?.reviewed ?? 0
  const weeks = weeksOf(days)

  return (
    <div>
      <p className="sr-only">{calendarSummary(days)}</p>
      <div
        aria-hidden
        className="grid gap-1 sm:gap-1.5"
        style={{ gridTemplateColumns: `auto repeat(${weeks.length}, minmax(0, 1fr))` }}
      >
        {/* Month names over the first week of each month. */}
        <span />
        {weeks.map((week, index) => {
          const month = monthName(week[0].date)
          const newMonth = index === 0 || month !== monthName(weeks[index - 1][0].date)
          return (
            <span
              key={week[0].date}
              className="h-4 overflow-visible text-[0.7rem] leading-none whitespace-nowrap text-ink-soft"
            >
              {newMonth ? month : ''}
            </span>
          )
        })}

        {WEEKDAYS.map((name, dayIndex) => (
          <Row key={dayIndex} name={name}>
            {weeks.map((week, weekIndex) => {
              const day = week[dayIndex]
              if (!day) return <span key={weekIndex} />
              const today = weekIndex === weeks.length - 1 && dayIndex === week.length - 1
              return (
                <span
                  key={day.date}
                  title={`${dayName(day.date)}: ${countLabel(day.reviewed)} reviewed`}
                  className={`h-6 w-full rounded-[0.3rem] transition-transform duration-200 ease-spring hover:scale-110 sm:h-8 sm:rounded-lg lg:h-9 ${LEVEL_TONES[heatLevel(day.reviewed, busiest)]} ${today ? 'ring-2 ring-grape/60 ring-offset-2 ring-offset-white' : ''}`}
                />
              )
            })}
          </Row>
        ))}
      </div>
    </div>
  )
}

/** One weekday: its name in the first column, then a square per week. */
function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <span className="flex items-center pr-2 text-[0.7rem] leading-none text-ink-soft">
        {name}
      </span>
      {children}
    </>
  )
}

/** "Less ▢▢▢▢▢ More": what the shades of the calendar mean. A picture only. */
export function CalendarLegend() {
  return (
    <div aria-hidden className="flex items-center gap-1.5 text-xs text-ink-soft">
      Less
      {LEVEL_TONES.map((tone) => (
        <span key={tone} className={`size-3 rounded-[0.25rem] ${tone}`} />
      ))}
      More
    </div>
  )
}
