import { useEffect, useId, useState } from 'react'
import { ApiError } from '../api/http.ts'
import {
  browserEnvironment,
  readReminderState,
  type ReminderState,
  turnOffReminders,
  turnOnReminders,
} from './reminders.ts'

/** The states in which the switch can be used. */
const SWITCHABLE: ReadonlySet<ReminderState> = new Set(['off', 'on', 'dismissed'])

/**
 * "Review reminders" in the profile menu: a switch that turns push reminders on or off for
 * this browser (see reminders.ts), with a line under it saying what it does or why it cannot.
 * The menu stays open when it is used, so the result can be seen.
 */
export function ReminderItem() {
  const [env] = useState(browserEnvironment)
  const [state, setState] = useState<ReminderState | 'checking'>('checking')
  /** What is being done right now, if anything. */
  const [busy, setBusy] = useState<'on' | 'off' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const labelId = useId()
  const hintId = useId()

  useEffect(() => {
    let current = true
    readReminderState(env).then(
      (found) => current && setState(found),
      (failure: unknown) => {
        if (!current) return
        setState('off')
        setError(messageOf(failure))
      },
    )
    return () => {
      current = false
    }
  }, [env])

  const on = state === 'on'
  const switchable = state !== 'checking' && SWITCHABLE.has(state) && busy === null

  async function toggle() {
    if (!switchable) return
    const wanted = on ? 'off' : 'on'
    setBusy(wanted)
    setError(null)
    try {
      setState(await (wanted === 'on' ? turnOnReminders(env) : turnOffReminders(env)))
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      setBusy(null)
    }
  }

  const hint =
    busy === 'on'
      ? 'Turning on…'
      : busy === 'off'
        ? 'Turning off…'
        : (error ?? hintFor(state, env.production))

  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={on}
      aria-disabled={!switchable || undefined}
      // Named by the first line only; the second describes it.
      aria-labelledby={labelId}
      aria-describedby={hintId}
      onClick={() => void toggle()}
      className={`group mt-1.5 flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-[0.95rem] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-grape ${switchable ? 'hover:bg-lilac/30 hover:text-grape' : 'cursor-default'}`}
    >
      {/* A bell. */}
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className="size-[1.125rem] shrink-0 fill-none stroke-ink-soft stroke-[1.75] transition-colors duration-200 group-hover:stroke-grape"
      >
        <path
          d="M5.5 13.5V9a4.5 4.5 0 0 1 9 0v4.5l1.5 1.5H4l1.5-1.5zM8.5 17h3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="min-w-0 flex-1">
        <span id={labelId} className="block">
          Review reminders
        </span>
        <span
          id={hintId}
          aria-live="polite"
          className="block text-sm leading-snug font-normal text-ink-soft"
        >
          {hint}
        </span>
      </span>
      {/* The switch itself; its state is the item's aria-checked. */}
      <span
        aria-hidden
        className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-grape' : 'bg-ink/15'} ${switchable ? '' : 'opacity-50'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-[translate] duration-200 ${on ? 'translate-x-4' : ''}`}
        />
      </span>
    </button>
  )
}

/** The line under the switch for `state`. */
function hintFor(state: ReminderState | 'checking', production: boolean): string {
  switch (state) {
    case 'checking':
      return 'Checking…'
    case 'on':
      return 'On: a nudge when words are due, never at night'
    case 'off':
      return 'A nudge when words are due'
    case 'dismissed':
      return 'Allow notifications when your browser asks'
    case 'blocked':
      return 'Notifications are blocked for this site. Allow them in your browser’s site settings.'
    case 'unsupported':
      return 'This browser can’t show reminders. On iPhone, add Inkling to your Home Screen first.'
    case 'not-set-up':
      return 'Not set up on this server yet'
    case 'no-worker':
      // `npm run dev` never registers the service worker, so push cannot reach the page.
      return production
        ? 'Not ready yet. Reload the page and try again.'
        : 'Only in a production build (npm run build), not in npm run dev'
  }
}

function messageOf(failure: unknown): string {
  return failure instanceof ApiError
    ? failure.message
    : 'Your browser could not turn reminders on. Please try again.'
}
