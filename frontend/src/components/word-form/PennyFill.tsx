import { PencilMascot, type PencilMood } from '../agent/PencilMascot.tsx'

/** Where a "Fill with Penny" request stands. */
export type FillStatus = 'idle' | 'loading' | 'done' | 'error'

const MOODS: Record<FillStatus, PencilMood> = {
  idle: 'idle',
  loading: 'thinking',
  done: 'happy',
  error: 'sad',
}

interface PennyFillProps {
  status: FillStatus
  /** What happened, said in the live region: progress, the result or the error. */
  message: string
  /** False until a term is typed: Penny needs something to start from. */
  canFill: boolean
  onFill: () => void
  /**
   * The meanings Penny offers to choose from, as chips. Empty when she gave no alternatives.
   */
  meanings: string[]
  /** The meaning in the form now, so the chip that matches it shows as chosen. */
  currentMeaning: string
  onPickMeaning: (meaning: string) => void
  /** The small look used in the pop-up. */
  compact?: boolean
}

/**
 * The "Fill with Penny" button under the term, with what came of it: a status line that screen
 * readers announce, and the other meanings Penny knows as chips that replace the meaning.
 */
export function PennyFill({
  status,
  message,
  canFill,
  onFill,
  meanings,
  currentMeaning,
  onPickMeaning,
  compact = false,
}: PennyFillProps) {
  const loading = status === 'loading'
  const text = compact ? 'text-xs' : 'text-sm'

  return (
    <div className={`flex flex-col gap-2 ${text}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <button
          type="button"
          // Not `disabled` while loading: a disabled button drops the keyboard focus.
          disabled={!canFill}
          aria-disabled={loading || undefined}
          onClick={() => {
            if (!loading) onFill()
          }}
          className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-lilac/45 py-1 pr-3.5 pl-2 font-medium text-grape ring-1 ring-grape/20 transition-[background-color,box-shadow,opacity] duration-200 ease-soft hover:bg-lilac/70 hover:ring-grape/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-progress ${text}`}
        >
          <PencilMascot mood={MOODS[status]} className="h-7 w-3" />
          {loading ? 'Penny is filling in…' : 'Fill with Penny'}
        </button>

        {/* Always in the page, so screen readers announce the text when it changes. */}
        <p
          aria-live="polite"
          className={`min-w-0 flex-1 basis-48 ${status === 'error' ? 'text-[#b3261e]' : 'text-ink-soft'}`}
        >
          {message}
        </p>
      </div>

      {meanings.length > 0 && (
        <div
          role="group"
          aria-label="Other meanings"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span aria-hidden className="mr-0.5 text-ink-soft">
            Other meanings:
          </span>
          {meanings.map((meaning) => {
            const chosen = meaning === currentMeaning.trim()
            return (
              <button
                key={meaning}
                type="button"
                aria-pressed={chosen}
                onClick={() => onPickMeaning(meaning)}
                className={`rounded-full px-2.5 py-1 wrap-anywhere ring-1 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${
                  chosen
                    ? 'bg-grape text-white ring-grape'
                    : 'bg-white text-ink ring-ink/15 hover:ring-grape/50'
                }`}
              >
                {meaning}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
