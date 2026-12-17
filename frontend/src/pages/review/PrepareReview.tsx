import { useEffect } from 'react'
import { Outlet } from 'react-router'
import { AGENT_CONNECTED } from '../../api/agent.ts'
import { watchSession, readStoredSession } from '../../api/auth.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { fillKeyWords, forgetKeyWords } from './keyWords.ts'
import { clearPrepared, prepareFor } from './prepared.ts'
import { clearKeptReviews } from './resume.ts'

/**
 * Around the notebook pages: as soon as someone signed in opens the app, Penny starts writing
 * the questions of their next review (the words due now, as the review page asks for them),
 * so the review does not wait for her. First she picks the key words of the due phrases that
 * have none (see keyWords.ts), so the questions she writes leave only those out. Quiet: if
 * anything fails, the review asks for the questions itself. Signing out forgets them, and any
 * review left part-way (see resume.ts).
 */
export function PrepareReview() {
  useEffect(() => {
    if (!AGENT_CONNECTED) return
    let current = true
    reviewsApi.due().then(
      async (due) => {
        // Saved on the server, which reads them when Penny writes the questions.
        await fillKeyWords(due.map(({ word }) => word))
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
        if (readStoredSession() === null) {
          clearPrepared()
          clearKeptReviews()
          forgetKeyWords()
        }
      }),
    [],
  )

  return <Outlet />
}
