import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { LandingPage } from './LandingPage.tsx'

function renderLanding() {
  return render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  )
}

describe('LandingPage', () => {
  it('opens with the headline', () => {
    renderLanding()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /every word\s*you meet\s*kept\./i,
    )
  })

  it('sends every start button to the notebook', () => {
    renderLanding()
    const starts = screen.getAllByRole('link', { name: /start your notebook|open notebook/i })
    expect(starts).toHaveLength(3)
    for (const link of starts) expect(link).toHaveAttribute('href', '/app')
  })

  it('writes out the whole example word for screen readers', () => {
    renderLanding()
    expect(screen.getByText('petrichor', { selector: '.sr-only' })).toBeInTheDocument()
    expect(
      screen.getByText('The smell of rain on dry earth.', { selector: '.sr-only' }),
    ).toBeInTheDocument()
  })

  it('brings words with the chosen tag to the front', async () => {
    const user = userEvent.setup()
    renderLanding()
    const shelf = screen.getByRole('heading', { name: /find it in a blink/i }).closest('section')!
    const terms = () =>
      within(shelf)
        .getAllByRole('heading', { level: 3, hidden: true })
        .map((heading) => heading.textContent)

    expect(terms().slice(0, 2)).toEqual(['wanderlust', 'cliffhanger'])

    await user.click(within(shelf).getByRole('button', { name: '#work' }))

    expect(terms().slice(0, 2)).toEqual(['delegate', 'deadline'])
    expect(within(shelf).getByRole('button', { name: '#work' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Words with other tags stay on the shelf, but are no longer announced.
    expect(within(shelf).getAllByRole('heading', { level: 3 })).toHaveLength(2)

    await user.click(within(shelf).getByRole('button', { name: 'All words' }))
    expect(within(shelf).getAllByRole('heading', { level: 3 })).toHaveLength(8)
  })
})
