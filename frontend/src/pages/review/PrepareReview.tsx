import { useEffect } from 'react'
import { Outlet } from 'react-router'
import { AGENT_CONNECTED } from '../../api/agent.ts'
import { watchSession, readStoredSession } from '../../api/auth.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { clearPrepared, prepareFor } from './prepared.ts'

/**
 * Around the notebook pages: as soon as someone signed in opens the app, Penny starts writing
 * the questions of their next review (the words due now, as the review page asks for them),
 * so the review does not wait for her. Quiet: if anything fails, the review asks for the
 * questions itself. Signing out forgets them.
 */
export function PrepareReview() {
  useEffect(() => {
    if (!AGENT_CONNECTED) return
    let current = true
    reviewsApi.due().then(
      (due) => {
        if (current) prepareFor(due)
      },
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [])

  useEffect(
    () =>
      watchSession(() => {
        if (readStoredSession() === null) clearPrepared()
      }),
    [],
  )

  return <Outlet />
}
