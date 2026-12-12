import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from './words.ts'

/** The outcome of one load, remembered with the request it answers. */
interface Result<T> {
  key: string
  attempt: number
  data: T | undefined
  error: ApiError | null
}

/**
 * Loads data when the component mounts and again whenever `key` changes.
 *
 * Returns:
 * - `data`: the loaded value; undefined until the first load for this `key` succeeds.
 * - `error`: why the latest load failed, or null.
 * - `loading`: true while a load is in flight.
 * - `reload`: fetch again, for example from a "Try again" button.
 */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [result, setResult] = useState<Result<T> | null>(null)
  const [attempt, setAttempt] = useState(0)
  const latestLoad = useRef(load)

  useEffect(() => {
    latestLoad.current = load
  })

  useEffect(() => {
    let cancelled = false
    latestLoad.current().then(
      (data) => {
        if (!cancelled) setResult({ key, attempt, data, error: null })
      },
      (cause: unknown) => {
        if (cancelled) return
        const error =
          cause instanceof ApiError
            ? cause
            : new ApiError(0, 'Something went wrong. Please try again.')
        setResult({ key, attempt, data: undefined, error })
      },
    )
    return () => {
      cancelled = true
    }
  }, [key, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])

  const settled = result !== null && result.key === key && result.attempt === attempt
  return {
    data: result?.key === key ? result.data : undefined,
    error: settled ? result.error : null,
    loading: !settled,
    reload,
  }
}
