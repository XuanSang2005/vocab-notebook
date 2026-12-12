import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installFakeSpeech } from '../test/fakeSpeech.ts'
import { SpeakButton } from './SpeakButton.tsx'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SpeakButton', () => {
  it('renders nothing where the browser cannot speak', () => {
    const { container } = render(<SpeakButton text="petrichor" withSlow />)
    expect(container).toBeEmptyDOMElement()
  })

  it('reads the term aloud when clicked, and shows it is speaking until the end', async () => {
    const user = userEvent.setup()
    const fake = installFakeSpeech()
    render(<SpeakButton text="petrichor" />)

    const button = screen.getByRole('button', { name: 'Pronounce “petrichor”' })
    expect(button).not.toHaveAttribute('data-speaking')

    await user.click(button)
    expect(fake.synth.speak).toHaveBeenCalledOnce()
    expect(fake.last()).toMatchObject({ text: 'petrichor', rate: 1, lang: 'en-US' })
    expect(button).toHaveAttribute('data-speaking', 'true')

    act(() => fake.last()!.onend?.())
    expect(button).not.toHaveAttribute('data-speaking')
  })

  it('has a slow button that reads at 0.7 when asked for', async () => {
    const user = userEvent.setup()
    const fake = installFakeSpeech()
    render(<SpeakButton text="petrichor" withSlow />)

    await user.click(screen.getByRole('button', { name: 'Pronounce “petrichor” slowly' }))
    expect(fake.last()).toMatchObject({ text: 'petrichor', rate: 0.7 })
    expect(screen.getByRole('button', { name: 'Pronounce “petrichor” slowly' })).toHaveAttribute(
      'data-speaking',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Pronounce “petrichor”' })).not.toHaveAttribute(
      'data-speaking',
    )
  })

  it('has no slow button unless asked for', () => {
    installFakeSpeech()
    render(<SpeakButton text="petrichor" />)
    expect(screen.queryByRole('button', { name: /slowly/ })).not.toBeInTheDocument()
  })

  it('keeps its click from reaching what is around it', async () => {
    const user = userEvent.setup()
    installFakeSpeech()
    const outer = vi.fn()
    render(
      <div onClick={outer}>
        <SpeakButton text="petrichor" />
      </div>,
    )

    await user.click(screen.getByRole('button', { name: 'Pronounce “petrichor”' }))
    expect(outer).not.toHaveBeenCalled()
  })
})
