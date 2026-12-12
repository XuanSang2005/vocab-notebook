import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { App } from './App.tsx'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App', () => {
  it('shows the landing page at the root', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/every word/i)
  })

  it('shows notebook pages inside the app frame', () => {
    renderAt('/app/new')
    expect(screen.getByRole('link', { name: /new word/i })).toHaveAttribute('href', '/app/new')
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('shows the not-found page for an unknown address', () => {
    renderAt('/nowhere')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/not found/i)
  })
})
