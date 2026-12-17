import { useRef, useState, type FormEvent } from 'react'
import { field, primaryButton, quietButton } from '../../components/styles.ts'
import { HintButton } from './HintButton.tsx'

interface TypedAnswerProps {
  focusOnMount: boolean
  /** What was sent as the answer: null before there is one, empty for "I don't know". */
  given: string | null
  correct: boolean
  placeholder: string
  onAnswer: (text: string) => void
  /** Shows a little more of the answer. Left out, there is no "Hint" button. */
  onHint?: () => void
  /** False when the hint shows all it ever will. */
  moreHints?: boolean
}

/**
 * The box the word is typed into, with "Check", "Hint" on a gap, and, for a word that will not
 * come, "I don't know".
 */
export function TypedAnswer({
  focusOnMount,
  given,
  correct,
  placeholder,
  onAnswer,
  onHint,
  moreHints = false,
}: TypedAnswerProps) {
  const [draft, setDraft] = useState('')
  const box = useRef<HTMLInputElement>(null)
  const answered = given !== null
  const empty = draft.trim() === ''

  function check(event: FormEvent) {
    event.preventDefault()
    if (!answered && !empty) onAnswer(draft)
  }

  return (
    <form onSubmit={check} className="flex flex-wrap items-center gap-3">
      <input
        ref={box}
        type="text"
        aria-label="Your answer"
        placeholder={placeholder}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        readOnly={answered}
        aria-invalid={answered && !correct}
        autoFocus={focusOnMount}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`${field} max-w-sm min-w-0 flex-1 basis-56 ${correct ? 'ring-2! ring-[#1d7a50]!' : ''}`}
      />
      {!answered && (
        <>
          <button type="submit" disabled={empty} className={`${primaryButton} min-h-11`}>
            Check
          </button>
          {onHint && (
            <HintButton
              disabled={!moreHints}
              onHint={() => {
                onHint()
                // Back to the box, to type on with the hint in mind.
                box.current?.focus()
              }}
            />
          )}
          <button type="button" onClick={() => onAnswer('')} className={`${quietButton} min-h-11`}>
            I don’t know
          </button>
        </>
      )}
    </form>
  )
}
