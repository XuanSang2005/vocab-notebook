import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from './AppShell.tsx'
import { AppErrorBoundary, ErrorBoundary } from './ErrorBoundary.tsx'
import { ChunkLoadError, lazyPage } from './lazyPage.ts'

/** Whether `Fragile` throws when drawn. */
let broken = true
function Fragile() {
  if (broken) throw new Error('The page broke')
  return <h1>Mended</h1>
}

/** A page whose code never finishes downloading. */
const Downloading = lazyPage(() => new Promise<never>(() => undefined), 'Page')
/** A page whose code is gone from the server, as after a new version was put online. */
const Deleted = lazyPage(
  () => Promise.reject<never>(new TypeError('Failed to fetch dynamically imported module')),
  'Page',
)

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppErrorBoundary>
        <Routes>
          <Route path="/landing" element={<Fragile />} />
          <Route element={<AppShell />}>
            <Route path="/app/fragile" element={<Fragile />} />
            <Route path="/app/downloading" element={<Downloading />} />
            <Route path="/app/deleted" element={<Deleted />} />
            <Route path="/app/library" element={<h1>The library</h1>} />
          </Route>
        </Routes>
      </AppErrorBoundary>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  broken = true
  window.localStorage.clear()
  // React reports every error a boundary catches; here those errors are the point.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('a notebook page that breaks', () => {
  it('shows a message in its place and keeps the top bar usable', () => {
    renderAt('/app/fragile')

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Notebook' })).toBeInTheDocument()
  })

  it('draws the page again with "Try again"', async () => {
    const user = userEvent.setup()
    renderAt('/app/fragile')

    broken = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(screen.getByRole('heading', { name: 'Mended' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('is forgotten when the person goes to another page', async () => {
    const user = userEvent.setup()
    renderAt('/app/fragile')

    await user.click(screen.getByRole('link', { name: 'Library' }))

    expect(await screen.findByRole('heading', { name: 'The library' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('a page that is still downloading', () => {
  it('waits under the top bar', () => {
    renderAt('/app/downloading')

    expect(screen.getByText('turning the page…').closest('[role="status"]')).not.toBeNull()
    expect(screen.getByRole('navigation', { name: 'Notebook' })).toBeInTheDocument()
  })
})

describe('a page whose code could not be downloaded', () => {
  it('offers to reload, as drawing it again would fail the same way', async () => {
    renderAt('/app/deleted')

    expect(await screen.findByRole('alert')).toHaveTextContent('This page did not load')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Notebook' })).toBeInTheDocument()
  })
})

describe('a page outside the notebook that breaks', () => {
  it('fills the window with the message and a way back to the notebook', () => {
    renderAt('/landing')

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.getByRole('link', { name: 'Inkling, your topics' })).toHaveAttribute(
      'href',
      '/app',
    )
  })
})

describe('lazyPage', () => {
  it('downloads a page once, however often it is asked for', async () => {
    const load = vi.fn(async () => ({ Page: () => <h1>Loaded</h1> }))
    const Page = lazyPage(load, 'Page')

    Page.preload()
    Page.preload()
    render(
      <Suspense fallback={null}>
        <Page />
      </Suspense>,
    )

    expect(await screen.findByRole('heading', { name: 'Loaded' })).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('tries again after a failed download, and fails with a ChunkLoadError', async () => {
    const offline = new TypeError('Failed to fetch dynamically imported module')
    const load = vi.fn(() => Promise.reject<{ Page: () => null }>(offline))
    const Page = lazyPage(load, 'Page')
    let caught: unknown = null

    render(
      <ErrorBoundary
        resetKey="/"
        fallback={(error) => {
          caught = error
          return null
        }}
      >
        <Suspense fallback={null}>
          <Page />
        </Suspense>
      </ErrorBoundary>,
    )
    await vi.waitFor(() => expect(caught).toBeInstanceOf(ChunkLoadError))
    expect((caught as ChunkLoadError).cause).toBe(offline)

    Page.preload()
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2))
  })
})
