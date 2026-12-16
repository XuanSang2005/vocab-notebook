import { useRef, useState } from 'react'
import { AGENT_CONNECTED } from '../../api/agent.ts'
import { ApiError } from '../../api/http.ts'
import {
  suggestMemoryAid,
  type MemoryAid as Aid,
  type MemoryAidRequest,
} from '../../api/memoryAid.ts'
import { WORD_LIMITS, type PartOfSpeech } from '../../types/word.ts'
import { PencilMascot, type PencilMood } from '../agent/PencilMascot.tsx'
import { errorText } from '../styles.ts'
import { addToNotes, AID_PARTS, aidLines, type AidPart } from './memoryAidNotes.ts'

/**
 * Said for a 503. The server's own words ("not available", "busy") do not reach the page for a
 * 5xx (see api/http.ts), so the cause is put plainly here: no AI key, or the AI is busy.
 */
const NOT_AVAILABLE =
  'Penny is not available right now: she may not be set up yet, or she is busy. Try again in a moment.'

/** Where a request stands, and what came of it. Every state but idle is about one term. */
type State =
  | { status: 'idle' }
  | { status: 'loading'; term: string }
  | { status: 'error'; term: string; message: string }
  | {
      status: 'shown'
      term: string
      aid: Aid
      /** The parts the learner has ticked. */
      chosen: AidPart[]
      /** True while the notes are being saved (on the word page). */
      saving: boolean
      /** Why the last save failed, or ''. */
      saveError: string
    }
  | { status: 'added'; term: string }

const MOODS: Record<State['status'], PencilMood> = {
  idle: 'idle',
  loading: 'thinking',
  error: 'sad',
  shown: 'happy',
  added: 'happy',
}

interface MemoryAidProps {
  /** The word as typed. Nothing can be asked until there is one. */
  term: string
  /** What the learner knows about the word so far, so Penny keeps to that sense. */
  meaning?: string | null
  partOfSpeech?: PartOfSpeech | '' | null
  example?: string | null
  /** The notes now: the chosen lines are added under them, never in their place. */
  notes: string
  /**
   * Called with the new notes when the learner presses "Add to notes". May return a promise
   * (the word page saves at once); if it rejects, the suggestion stays and the error is shown.
   */
  onAdd: (notes: string) => void | Promise<unknown>
  /** The small look used in the pop-up. */
  compact?: boolean
}

/**
 * "Suggest a memory aid": asks Penny for a memory trick, the word's real parts and common
 * collocations, shows them with a box to tick for each, and adds the ticked ones to the notes
 * as plain lines. Nothing changes until the learner presses "Add to notes". Not shown while
 * Penny is not set up (AGENT_CONNECTED), like "Fill with Penny".
 */
export function MemoryAid({
  term,
  meaning,
  partOfSpeech,
  example,
  notes,
  onAdd,
  compact = false,
}: MemoryAidProps) {
  const [stored, setStored] = useState<State>({ status: 'idle' })
  // Counts requests, so an answer to an older one (an older term, perhaps) is dropped.
  const latestRequest = useRef(0)

  if (!AGENT_CONNECTED) return null

  const typed = term.trim()
  // A suggestion is about the term it was asked for; once the term changes it no longer applies.
  const state: State =
    stored.status !== 'idle' && stored.term !== typed ? { status: 'idle' } : stored
  const loading = state.status === 'loading'
  const text = compact ? 'text-xs' : 'text-sm'

  async function ask() {
    if (typed === '' || loading) return
    const request = ++latestRequest.current
    setStored({ status: 'loading', term: typed })

    // Only what is filled in is sent: empty text tells Penny nothing.
    const word: MemoryAidRequest = { term: typed }
    if (meaning?.trim()) word.meaning = meaning.trim()
    if (partOfSpeech) word.partOfSpeech = partOfSpeech
    if (example?.trim()) word.example = example.trim()

    try {
      const aid = await suggestMemoryAid(word)
      if (request !== latestRequest.current) return
      const lines = aidLines(aid)
      setStored({
        status: 'shown',
        term: typed,
        aid,
        chosen: AID_PARTS.filter((part) => lines[part] !== undefined),
        saving: false,
        saveError: '',
      })
    } catch (cause) {
      if (request !== latestRequest.current) return
      setStored({
        status: 'error',
        term: typed,
        message:
          cause instanceof ApiError
            ? cause.status === 503
              ? NOT_AVAILABLE
              : cause.message
            : 'Penny could not think of a memory aid. Please try again.',
      })
    }
  }

  const message =
    state.status === 'error'
      ? state.message
      : state.status === 'added'
        ? 'Added to your notes.'
        : state.status === 'shown'
          ? 'Tick what you want in your notes.'
          : ''

  return (
    <div className={`flex flex-col gap-2 ${text}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <button
          type="button"
          // Not `disabled` while loading: a disabled button drops the keyboard focus.
          disabled={typed === ''}
          aria-disabled={loading || undefined}
          onClick={() => void ask()}
          className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-lilac/45 py-1 pr-3.5 pl-2 font-medium text-grape ring-1 ring-grape/20 transition-[background-color,box-shadow,opacity] duration-200 ease-soft hover:bg-lilac/70 hover:ring-grape/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-progress ${text}`}
        >
          <PencilMascot mood={MOODS[state.status]} className="h-7 w-3" />
          {loading ? 'Penny is thinking…' : 'Suggest a memory aid'}
        </button>

        {/* Always in the page, so screen readers announce the text when it changes. */}
        <p
          aria-live="polite"
          className={`min-w-0 flex-1 basis-48 ${state.status === 'error' ? 'text-[#b3261e]' : 'text-ink-soft'}`}
        >
          {message}
        </p>
      </div>

      {state.status === 'shown' && (
        <Preview
          state={state}
          notes={notes}
          compact={compact}
          onChoose={(chosen) => setStored({ ...state, chosen, saveError: '' })}
          onDismiss={() => setStored({ status: 'idle' })}
          onAdd={async (next) => {
            setStored({ ...state, saving: true, saveError: '' })
            try {
              await onAdd(next)
              setStored({ status: 'added', term: state.term })
            } catch (cause) {
              setStored({
                ...state,
                saving: false,
                saveError:
                  cause instanceof Error
                    ? cause.message
                    : 'Something went wrong. Please try again.',
              })
            }
          }}
        />
      )}
    </div>
  )
}

interface PreviewProps {
  state: Extract<State, { status: 'shown' }>
  notes: string
  compact: boolean
  onChoose: (chosen: AidPart[]) => void
  onDismiss: () => void
  onAdd: (notes: string) => Promise<void>
}

/** Penny's suggestion: one box per part, each labelled with the line it adds to the notes. */
function Preview({ state, notes, compact, onChoose, onDismiss, onAdd }: PreviewProps) {
  const lines = aidLines(state.aid)
  const offered = AID_PARTS.filter((part) => lines[part] !== undefined)
  const chosenLines = offered
    .filter((part) => state.chosen.includes(part))
    .map((part) => lines[part]!)
  const next = addToNotes(notes, chosenLines)
  // The notes field has a limit; the word page could not save past it, and the form would only
  // complain at saving. Better to say so here, while the learner can still untick something.
  const tooLong = next.length > WORD_LIMITS.notesMax
  const canAdd = chosenLines.length > 0 && !tooLong && !state.saving
  const small = compact ? 'text-xs' : 'text-sm'

  return (
    <div
      role="group"
      aria-label="Penny’s memory aid"
      className="rounded-2xl bg-lilac/20 px-3.5 py-3 ring-1 ring-grape/15"
    >
      <ul className="space-y-2">
        {offered.map((part) => {
          const line = lines[part]!
          const cut = line.indexOf(': ')
          return (
            <li key={part}>
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={state.chosen.includes(part)}
                  onChange={(event) =>
                    onChoose(
                      event.target.checked
                        ? [...state.chosen, part]
                        : state.chosen.filter((chosen) => chosen !== part),
                    )
                  }
                  className="mt-0.5 size-4 shrink-0 accent-grape"
                />
                <span className="min-w-0 wrap-anywhere text-ink">
                  <span className="font-medium text-grape">{line.slice(0, cut + 1)}</span>
                  {line.slice(cut + 1)}
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      {tooLong && (
        <p className={`mt-2 ${errorText} ${small}`}>
          That would make the notes longer than {WORD_LIMITS.notesMax} characters. Untick something
          or shorten your notes first.
        </p>
      )}
      {/* Always in the page, so screen readers announce a failed save. */}
      <div role="alert">
        {state.saveError && (
          <p className={`mt-2 ${errorText} ${small}`}>Not saved. {state.saveError}</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => void onAdd(next)}
          className={`rounded-full bg-grape px-3.5 py-1.5 font-medium text-white transition-colors duration-200 hover:bg-[#5f4ee0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:cursor-not-allowed disabled:opacity-50 ${small}`}
        >
          {state.saving ? 'Saving…' : 'Add to notes'}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className={`rounded-full px-3 py-1.5 font-medium text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${small}`}
        >
          Dismiss
        </button>
      </div>
    </div>
  )
}
