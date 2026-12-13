import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { checkSession, isSessionChecked } from '../api/auth.ts'
import { useSession } from '../hooks/useSession.ts'
import { paths } from '../routes.ts'

/**
 * Shows the notebook pages under it only to a signed-in person. Anyone else is sent to the
 * sign-in page, which brings them back here afterwards (/login?next=<this page>).
 *
 * A person this browser remembers is let in at once; if the server disagrees, the first API
 * call answers 401, the session is forgotten (api/auth.ts) and this sends them to sign in.
 * A person it does not remember may still have a session cookie (for example just back from
 * Google), so the server is asked first.
 */
export function RequireSignIn() {
  const session = useSession()
  const location = useLocation()
  const [checked, setChecked] = useState(isSessionChecked)

  useEffect(() => {
    if (checked) return
    let current = true
    void checkSession().then(() => {
      if (current) setChecked(true)
    })
    return () => {
      current = false
    }
  }, [checked])

  if (session) return <Outlet />
  if (!checked) {
    return (
      <p role="status" className="sr-only">
        Checking that you are signed in…
      </p>
    )
  }
  const here = `${location.pathname}${location.search}${location.hash}`
  return <Navigate to={paths.loginThenOpen(here)} replace />
}
