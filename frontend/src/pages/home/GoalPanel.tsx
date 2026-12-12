import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { progressApi } from '../../api/progress.ts'
import { useLoad } from '../../api/useLoad.ts'
import { GoalRing } from '../../components/GoalRing.tsx'
import { errorText, field, primaryButton, quietButton } from '../../components/styles.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import {
  dateOfDay,
  dayName,
  daysLabel,
  GOAL_LIMITS,
  type DayCount,
  type Progress,
} from '../../types/progress.ts'

/**
 * "Today's goal": how many words were reviewed today against the daily goal (a ring and the
 * numbers), the streak of days that reached it, and the last 7 days. The goal can be changed
 * right here. From GET /api/progress. Like "due today", loading and a failed load stay small
 * and quiet, so the home page never depends on it.
 */
export function GoalPanel() {
  const load = useLoad('progress', () => progressApi.get())
  /** The answer to the last goal change; newer than what was loaded. */
  const [saved, setSaved] = useState<Progress | null>(null)
  const [editing, setEditing] = useState(false)
  const progress = saved ?? load.data

  // When the editor closes, the focus goes back to the button that opened it.
  const changeButton = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (editing || !refocus.current) return
    refocus.current = false
    changeButton.current?.focus()
  }, [editing])
  const closeEditor = () => {
    refocus.current = true
    setEditing(false)
  }

  if (load.error && !saved) {
    return (
      <Panel>
        <p className="mt-2 text-sm text-ink-soft">Your daily goal did not load.</p>
        <button
          type="button"
          onClick={load.reload}
          className={`${quietButton} mt-3 min-h-11 px-4 py-2 text-sm`}
        >
          Retry
        </button>
      </Panel>
    )
  }

  if (!progress) {
    return (
      <Panel busy>
        <div className="mt-3 flex items-center gap-4" aria-hidden>
          <div className="size-20 animate-pulse rounded-full bg-ink/10" />
          <div className="h-8 w-28 animate-pulse rounded-xl bg-ink/10" />
        </div>
        <span className="sr-only">Loading…</span>
      </Panel>
    )
  }

  const { goal, reviewedToday, todayDone, streak, bestStreak, days } = progress
  const left = goal - reviewedToday

  return (
    <Panel
      action={
        !editing && (
          <button
            ref={changeButton}
            type="button"
            onClick={() => setEditing(true)}
            className="-my-2 -mr-2 min-h-11 rounded-full px-3 text-sm text-grape transition-colors duration-200 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
          >
            Change goal
          </button>
        )
      }
    >
      {editing ? (
        <GoalEditor
          goal={goal}
          onSaved={(next) => {
            setSaved(next)
            closeEditor()
          }}
          onCancel={closeEditor}
        />
      ) : (
        <div className="mt-3 flex items-center gap-4">
          <GoalRing done={reviewedToday} goal={goal} />
          <div className="min-w-0">
            <p className="font-display text-2xl leading-tight tracking-tight">
              {todayDone
                ? `${countLabel(reviewedToday)} today`
                : `${reviewedToday} of ${countLabel(goal)}`}
            </p>
            <p className="mt-0.5 text-sm text-ink-soft">
              {todayDone ? `Goal of ${goal} reached.` : `${countLabel(left)} to go today.`}
            </p>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-ink/10 pt-3">
        <p className="text-sm">
          {streak > 0 ? (
            <>
              <span className="font-display text-lg tracking-tight">{daysLabel(streak)}</span> in a
              row
            </>
          ) : (
            <span className="text-ink-soft">No streak yet. Reach the goal to start one.</span>
          )}
        </p>
        {bestStreak > 0 && <p className="text-xs text-ink-soft">Best: {daysLabel(bestStreak)}</p>}
      </div>

      <WeekStrip days={days} goal={goal} />
    </Panel>
  )
}

/** The frame of the panel, with its title and an optional button beside it. */
function Panel({
  children,
  busy = false,
  action,
}: {
  children: ReactNode
  busy?: boolean
  action?: ReactNode
}) {
  return (
    <section
      aria-labelledby="goal-title"
      aria-busy={busy || undefined}
      className="rounded-3xl bg-white/70 p-5 ring-1 ring-ink/10"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="goal-title" className="font-hand text-2xl leading-none text-grape">
          today’s goal
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

/**
 * The last 7 days as small columns, today last: each fills up to the goal, green when the
 * goal was reached. Screen readers get each day as a sentence instead.
 */
function WeekStrip({ days, goal }: { days: DayCount[]; goal: number }) {
  return (
    <ol aria-label="The last 7 days" className="mt-3 grid grid-cols-7 gap-1.5">
      {days.map((day, index) => {
        const reached = day.reviewed >= goal
        const share = goal > 0 ? Math.min(day.reviewed / goal, 1) : 0
        const today = index === days.length - 1
        const weekday = dateOfDay(day.date).toLocaleDateString('en-GB', { weekday: 'narrow' })
        return (
          <li key={day.date} className="flex flex-col items-center gap-1">
            <span className="sr-only">
              {today ? 'Today' : dayName(day.date)}: {countLabel(day.reviewed)}
              {reached ? ', goal reached' : ''}
            </span>
            <span
              aria-hidden
              className={`relative flex h-9 w-full items-end overflow-hidden rounded-lg bg-ink/5 ${today ? 'ring-1 ring-grape/40' : ''}`}
            >
              <span
                className={`w-full rounded-lg ${reached ? 'bg-leaf' : 'bg-violet/60'}`}
                style={{ height: `${share * 100}%` }}
              />
            </span>
            <span
              aria-hidden
              className={`text-[0.7rem] leading-none ${today ? 'font-medium text-ink' : 'text-ink-soft'}`}
            >
              {weekday}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

interface GoalEditorProps {
  goal: number
  onSaved: (progress: Progress) => void
  onCancel: () => void
}

/** A small form in place of the ring: the number of words a day, Save and Cancel. */
function GoalEditor({ goal, onSaved, onCancel }: GoalEditorProps) {
  const inputId = useId()
  const errorId = useId()
  const [text, setText] = useState(String(goal))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    const value = Number(text)
    if (!Number.isInteger(value) || value < GOAL_LIMITS.min || value > GOAL_LIMITS.max) {
      setError(`Choose a whole number from ${GOAL_LIMITS.min} to ${GOAL_LIMITS.max}.`)
      return
    }
    setSaving(true)
    setError(null)
    try {
      onSaved(await progressApi.setGoal(value))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The goal was not saved.')
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={save}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
      noValidate
      className="mt-3"
    >
      <label htmlFor={inputId} className="text-sm text-ink-soft">
        Words to review each day
      </label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          id={inputId}
          type="number"
          inputMode="numeric"
          min={GOAL_LIMITS.min}
          max={GOAL_LIMITS.max}
          step={1}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          // The form replaces the button that opened it: the focus would otherwise be lost.
          autoFocus
          className={`${field} w-24 py-2`}
        />
        <button
          type="submit"
          disabled={saving}
          className={`${primaryButton} min-h-11 px-4 py-2 text-sm`}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
        >
          Cancel
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className={`mt-2 ${errorText}`}>
          {error}
        </p>
      )}
    </form>
  )
}
