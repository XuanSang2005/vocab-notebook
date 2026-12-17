import { Component, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { paths } from '../routes.ts'
import { ChunkLoadError } from './lazyPage.ts'
import { Logo } from './Logo.tsx'
import { primaryButton, quietButton } from './styles.ts'

interface ErrorBoundaryProps {
  children: ReactNode
  /** Clears the error when it changes. The address, so going to another page starts afresh. */
  resetKey: string
  /** Drawn instead of `children` after one of them threw. `retry` draws them again. */
  fallback: (error: unknown, retry: () => void) => ReactNode
}

interface ErrorBoundaryState {
  failed: boolean
  error: unknown
  resetKey: string
}

/**
 * Catches an error thrown while drawing `children`, so one broken page shows a message instead
 * of blanking the whole window. React needs a class for this; `PageErrorBoundary` and
 * `AppErrorBoundary` below are the two used in the app.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false, error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { failed: true, error }
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    // Checked before drawing, so the broken page is not drawn once more on the way out.
    if (props.resetKey === state.resetKey) return null
    return { failed: false, error: null, resetKey: props.resetKey }
  }

  retry = () => this.setState({ failed: false, error: null })

  render() {
    if (this.state.failed) return this.props.fallback(this.state.error, this.retry)
    return this.props.children
  }
}

/**
 * Around the page inside the top bar (AppShell): a page that breaks shows the message in its
 * place, and the top bar stays, so the person can still go elsewhere. Going elsewhere clears it.
 */
export function PageErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary
      resetKey={pathname}
      fallback={(error, retry) => <ErrorMessage error={error} retry={retry} />}
    >
      {children}
    </ErrorBoundary>
  )
}

/**
 * Around the whole app, for what breaks outside a notebook page (the landing page, sign-in, the
 * top bar itself): the message fills the window, with a way back to the notebook.
 */
export function AppErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary
      resetKey={pathname}
      fallback={(error, retry) => (
        <div data-paper className="min-h-svh bg-paper px-4 py-8 font-sans text-ink sm:px-8">
          <Link to={paths.notebook} aria-label="Inkling, your topics" className="inline-block">
            <Logo className="text-xl" />
          </Link>
          <div className="pt-[12svh]">
            <ErrorMessage error={error} retry={retry} />
          </div>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  )
}

/** Reloads the page, which also fetches the newest version of the app. */
function reload() {
  window.location.reload()
}

/**
 * The message itself, in words for the person rather than the error's own. A page whose code
 * could not be downloaded only gets "Reload": drawing it again would fail the same way.
 */
function ErrorMessage({ error, retry }: { error: unknown; retry: () => void }) {
  const missingCode = error instanceof ChunkLoadError
  return (
    <section
      role="alert"
      className="mx-auto w-full max-w-md animate-fade-up rounded-3xl bg-white px-6 py-8 text-center ring-1 ring-ink/10 [animation-duration:0.4s]"
    >
      <p aria-hidden className="-rotate-2 font-hand text-2xl text-grape">
        {missingCode ? 'a page is missing' : 'oops, an ink blot'}
      </p>
      <h2 className="mt-2 font-display text-2xl tracking-tight">
        {missingCode ? 'This page did not load' : 'Something went wrong'}
      </h2>
      <p className="mt-2 text-ink-soft">
        {missingCode
          ? 'Inkling may have been updated since you opened it, or the connection dropped. Reloading fetches the latest version.'
          : 'This page ran into a problem. Your words are safe; try again, or reload the page.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {missingCode ? (
          <button type="button" onClick={reload} className={`${primaryButton} min-h-11`}>
            Reload
          </button>
        ) : (
          <>
            <button type="button" onClick={retry} className={`${primaryButton} min-h-11`}>
              Try again
            </button>
            <button type="button" onClick={reload} className={`${quietButton} min-h-11`}>
              Reload
            </button>
          </>
        )}
      </div>
    </section>
  )
}
