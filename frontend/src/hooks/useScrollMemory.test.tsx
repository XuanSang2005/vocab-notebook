import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RETURN_STATE, useScrollMemory } from './useScrollMemory.ts'

/** How tall the page is, and how far down it is scrolled: jsdom draws nothing. */
let pageHeight = 4000
let scrolledTo = 0
const scrollTo = vi.fn((_x: number, y: number) => {
  scrolledTo = y
})

function List({ ready }: { ready: boolean }) {
  useScrollMemory(ready)
  return (
    <>
      <p>The list</p>
      <Link to="/word">Open a word</Link>
    </>
  )
}

function WordPage() {
  const navigate = useNavigate()
  return (
    <>
      <Link to="/list" state={RETURN_STATE}>
        Back to the list
      </Link>
      <Link to="/list">The list again</Link>
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
    </>
  )
}

function renderApp(ready = true) {
  const tree = (isReady: boolean) => (
    <MemoryRouter initialEntries={['/list']}>
      <Routes>
        <Route path="/list" element={<List ready={isReady} />} />
        <Route path="/word" element={<WordPage />} />
      </Routes>
    </MemoryRouter>
  )
  const view = render(tree(ready))
  return { ...view, rerenderReady: (isReady: boolean) => view.rerender(tree(isReady)) }
}

/** Scrolls the page to `y`, as the learner would, and lets the position be written down. */
async function scrollPage(y: number) {
  scrolledTo = y
  window.dispatchEvent(new Event('scroll'))
  await act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))))
}

/** Lets a few frames pass. */
async function frames(count = 3) {
  for (let i = 0; i < count; i++) {
    await act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))))
  }
}

beforeEach(() => {
  window.sessionStorage.clear()
  pageHeight = 4000
  scrolledTo = 0
  scrollTo.mockClear()
  vi.spyOn(window, 'scrollTo').mockImplementation(scrollTo as unknown as typeof window.scrollTo)
  vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => scrolledTo)
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockImplementation(() => pageHeight)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useScrollMemory', () => {
  it('takes the learner back to where they were, through a link that says so', async () => {
    const user = userEvent.setup()
    renderApp()
    await frames()
    await scrollPage(900)

    await user.click(screen.getByRole('link', { name: 'Open a word' }))
    scrolledTo = 0
    await user.click(screen.getByRole('link', { name: 'Back to the list' }))
    await frames()

    expect(scrollTo).toHaveBeenLastCalledWith(0, 900)
  })

  it('takes them back with the browser’s Back button too', async () => {
    const user = userEvent.setup()
    renderApp()
    await frames()
    await scrollPage(1200)

    await user.click(screen.getByRole('link', { name: 'Open a word' }))
    await user.click(screen.getByRole('button', { name: 'Browser back' }))
    await frames()

    expect(scrollTo).toHaveBeenLastCalledWith(0, 1200)
  })

  it('opens the page at the top when it is reached any other way', async () => {
    const user = userEvent.setup()
    renderApp()
    await frames()
    await scrollPage(900)

    await user.click(screen.getByRole('link', { name: 'Open a word' }))
    await user.click(screen.getByRole('link', { name: 'The list again' }))
    await frames()

    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('waits for the page to be tall enough', async () => {
    const user = userEvent.setup()
    window.sessionStorage.setItem('inkling:scroll', JSON.stringify({ '/list': 2000 }))
    renderApp()
    await frames()
    pageHeight = 0
    await user.click(screen.getByRole('link', { name: 'Open a word' }))
    await user.click(screen.getByRole('link', { name: 'Back to the list' }))

    // The page is ready but still short (the rest of the list draws a moment later): it goes
    // as far as it can, and keeps trying.
    pageHeight = 1500
    await frames(2)
    expect(scrollTo).toHaveBeenLastCalledWith(0, 1500 - window.innerHeight)
    pageHeight = 4000
    await frames(3)

    expect(scrollTo).toHaveBeenLastCalledWith(0, 2000)
  })

  it('does not restore before the page says it is ready', async () => {
    const user = userEvent.setup()
    window.sessionStorage.setItem('inkling:scroll', JSON.stringify({ '/list': 700 }))
    const { rerenderReady } = renderApp(false)
    await user.click(screen.getByRole('link', { name: 'Open a word' }))
    await user.click(screen.getByRole('link', { name: 'Back to the list' }))
    await frames()
    expect(scrollTo).not.toHaveBeenCalled()

    rerenderReady(true)
    await frames()
    expect(scrollTo).toHaveBeenLastCalledWith(0, 700)
  })

  it('does not let a scroll before the position is back overwrite it', async () => {
    const user = userEvent.setup()
    window.sessionStorage.setItem('inkling:scroll', JSON.stringify({ '/list': 700 }))
    const { rerenderReady } = renderApp(false)
    await user.click(screen.getByRole('link', { name: 'Open a word' }))
    await user.click(screen.getByRole('link', { name: 'Back to the list' }))
    await scrollPage(0)

    expect(JSON.parse(window.sessionStorage.getItem('inkling:scroll')!)).toEqual({ '/list': 700 })
    rerenderReady(true)
    await frames()
    expect(scrollTo).toHaveBeenLastCalledWith(0, 700)
  })
})
