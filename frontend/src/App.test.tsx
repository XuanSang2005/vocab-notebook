import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from './App.tsx'

describe('App', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('shows the landing page at the root', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/every word/i)
  })

  it('shows the notebook at /app', () => {
    window.history.replaceState(null, '', '/app')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Vocab Notebook' })).toBeInTheDocument()
  })
})
