import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CaptureSetupPage } from './CaptureSetupPage.tsx'

function renderPage() {
  return render(
    <MemoryRouter>
      <CaptureSetupPage />
    </MemoryRouter>,
  )
}

describe('CaptureSetupPage', () => {
  it('offers the bookmarklet, built for this app’s address', () => {
    renderPage()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Save words from the web' }),
    ).toBeInTheDocument()

    const bookmarklet = screen.getByText('＋ Vocab Notebook')
    const href = bookmarklet.getAttribute('href') ?? ''
    expect(href.startsWith('javascript:')).toBe(true)
    expect(decodeURIComponent(href)).toContain(
      JSON.stringify(`${window.location.origin}/app/capture`),
    )
    expect(bookmarklet).toHaveAttribute('draggable', 'true')
  })

  it('says to drag it, rather than running it, when it is clicked here', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByText('＋ Vocab Notebook'))

    expect(screen.getByRole('status')).toHaveTextContent(/drag it to your bookmarks bar/i)
  })
})
