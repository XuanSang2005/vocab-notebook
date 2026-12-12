import { countLabel } from '../../components/word-list/filters.ts'
import { dayName, type StatsDay } from '../../types/progress.ts'
import { calendarSummary, calendarTotals, heatLevel, monthName, weeksOf } from './stats.ts'

/** The colour of each level of `heatLevel`, from an empty day to the busiest. */
const LEVEL_TONES = ['bg-ink/[0.06]', 'bg-lilac', 'bg-violet/55', 'bg-violet', 'bg-grape']

/** Row labels: only every other weekday, as there is no room for all seven. */
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', '']

/**
 * The last 12 weeks as a calendar: one column per week (Monday at the top), one square per
 * day, darker for more words reviewed, with the weeks' totals beside it. Pointing at a square
 * tells its day and count. Screen readers get one sentence that sums the squares up instead
 * of 84 of them.
 */
export function ActivityCalendar({ days }: { days: StatsDay[] }) {
  const totals = calendarTotals(days)
  const busiest = totals.busiest?.reviewed ?? 0
  const weeks = weeksOf(days)

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-14">
      <div className="min-w-0">
        <p className="sr-only">{calendarSummary(days)}</p>
        <div aria-hidden className="flex gap-1 overflow-x-auto pb-1">
          <div className="grid shrink-0 grid-rows-[1rem_repeat(7,1fr)] gap-1 pr-1.5 text-[0.7rem] text-ink-soft">
            <span />
            {WEEKDAYS.map((name, index) => (
              <span key={index} className="flex items-center leading-none">
                {name}
              </span>
            ))}
          </div>
          {weeks.map((week, index) => {
            const month = monthName(week[0].date)
            const newMonth = index === 0 || month !== monthName(weeks[index - 1][0].date)
            return (
              <div
                key={week[0].date}
                className="grid shrink-0 grid-rows-[1rem_repeat(7,auto)] gap-1"
              >
                <span className="text-[0.7rem] leading-none whitespace-nowrap text-ink-soft">
                  {newMonth ? month : ''}
                </span>
                {week.map((day, dayIndex) => (
                  <span
                    key={day.date}
                    title={`${dayName(day.date)}: ${countLabel(day.reviewed)} reviewed`}
                    className={`size-[1.1rem] rounded-[0.3rem] sm:size-6 sm:rounded-md ${LEVEL_TONES[heatLevel(day.reviewed, busiest)]} ${index === weeks.length - 1 && dayIndex === week.length - 1 ? 'ring-2 ring-grape/50 ring-offset-1 ring-offset-white' : ''}`}
                  />
                ))}
              </div>
            )
          })}
        </div>
        <div
          aria-hidden
          className="mt-3 flex items-center justify-end gap-1.5 text-xs text-ink-soft"
        >
          Less
          {LEVEL_TONES.map((tone) => (
            <span key={tone} className={`size-3 rounded-[0.2rem] ${tone}`} />
          ))}
          More
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 lg:mt-5 lg:w-56 lg:grid-cols-1 lg:border-l lg:border-ink/10 lg:pl-8">
        <Total label="Words reviewed" value={totals.reviewed.toLocaleString('en-GB')} />
        <Total label="Answers" value={totals.answers.toLocaleString('en-GB')} />
        <Total
          label="Busiest day"
          value={totals.busiest ? countLabel(totals.busiest.reviewed) : '–'}
          note={totals.busiest ? dayName(totals.busiest.date) : undefined}
        />
      </dl>
    </div>
  )
}

/** One total beside the calendar: its name, the number, and an optional note under it. */
function Total({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-sm text-ink-soft">
        {label}
        {note && <span className="block text-xs">{note}</span>}
      </dt>
      <dd className="font-display text-2xl tracking-tight">{value}</dd>
    </div>
  )
}
