import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, wordsApi } from '../../api/words.ts'
import { dangerButton, errorText, quietButton } from '../../components/styles.ts'

/**
 * Where the delete flow stands:
 * - `closed`: only the "Delete" button is shown.
 * - `asking`: the confirmation is open and waits for an answer.
 * - `deleting`: the user confirmed and the request is on its way.
 */
type Step = 'closed' | 'asking' | 'deleting'

interface DeleteWordProps {
  /** The word to delete. */
  id: string
  /** Where to go once it is deleted: the list the word was in. */
  backTo: string
}

/**
 * The "Delete" button of the word page. It asks first, in the page: pressing it swaps the
 * button for a small confirmation. After a successful delete the user lands on `backTo`.
 */
export function DeleteWord({ id, backTo }: DeleteWordProps) {
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('closed')
  const [error, setError] = useState<string | null>(null)

  const deleteButton = useRef<HTMLButtonElement>(null)
  const confirmation = useRef<HTMLDivElement>(null)
  // Set when the user cancels, so the effect below knows to hand focus back to "Delete".
  const returnFocus = useRef(false)
  // False once the user has left this page, so a slow delete does not pull them back.
  const onPage = useRef(true)

  const questionId = useId()
  const errorId = useId()

  useEffect(() => {
    onPage.current = true
    return () => {
      onPage.current = false
    }
  }, [])

  // Focus follows the flow. It can only move after React has drawn the new step, because the
  // element to focus does not exist before that; hence an effect and not the click handler.
  useEffect(() => {
    if (step === 'asking') {
      // Also runs after a failed delete: the disabled button lost focus, so bring it back.
      confirmation.current?.focus()
    }
    if (step === 'closed' && returnFocus.current) {
      returnFocus.current = false
      deleteButton.current?.focus()
    }
  }, [step])

  // Escape cancels wherever the focus is, but only while the question is waiting.
  useEffect(() => {
    if (step !== 'asking') return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') cancel()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [step])

  function cancel() {
    returnFocus.current = true
    setError(null)
    setStep('closed')
  }

  async function deleteWord() {
    setError(null)
    setStep('deleting')
    try {
      await wordsApi.remove(id)
    } catch (cause) {
      if (!onPage.current) return
      // 404 means the word is already gone (deleted in another tab), which is what was asked.
      const alreadyGone = cause instanceof ApiError && cause.status === 404
      if (!alreadyGone) {
        setError(
          cause instanceof ApiError ? cause.message : 'Something went wrong. Please try again.',
        )
        setStep('asking')
        return
      }
    }
    // `replace` so the browser's Back button does not return to the deleted word.
    if (onPage.current) navigate(backTo, { replace: true })
  }

  if (step === 'closed') {
    return (
      <button
        ref={deleteButton}
        type="button"
        className={dangerButton}
        onClick={() => setStep('asking')}
      >
        Delete
      </button>
    )
  }

  const deleting = step === 'deleting'

  return (
    <div
      ref={confirmation}
      role="group"
      aria-labelledby={questionId}
      aria-describedby={error ? errorId : undefined}
      // -1: can take focus from code, but is not a stop when tabbing through the page.
      tabIndex={-1}
      className="w-full rounded-3xl bg-white p-4 ring-1 ring-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape sm:w-auto sm:max-w-sm"
    >
      <p id={questionId} className="font-medium">
        Delete this word? It can't be undone.
      </p>

      {error && (
        <p id={errorId} role="alert" className={`${errorText} mt-2 wrap-anywhere`}>
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={dangerButton} disabled={deleting} onClick={deleteWord}>
          {deleting ? 'Deleting…' : 'Delete'}
        </button>
        <button type="button" className={quietButton} disabled={deleting} onClick={cancel}>
          Keep it
        </button>
      </div>
    </div>
  )
}
