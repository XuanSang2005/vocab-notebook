import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askAgent } from '../../api/agent.ts'
import { ApiError } from '../../api/http.ts'
import { AgentWidget } from './AgentWidget.tsx'

vi.mock('../../api/agent.ts', () => ({ AGENT_CONNECTED: false, askAgent: vi.fn() }))
const ask = vi.mocked(askAgent)

const mascot = () => screen.getByRole('button', { name: /penny/i })
const chat = () => within(screen.getByRole('dialog', { name: 'Chat with Penny' }))
const messageBox = () => chat().getByLabelText('Message to Penny')

/**
 * Matches one chat bubble by who speaks and what is said. The speaker is hidden text inside
 * the bubble ("Penny: " / "You: "), so the whole bubble has to be compared, not one text node.
 */
const said =
  (speaker: 'Penny' | 'You', text: string | RegExp) => (_: string, element: Element | null) => {
    if (element?.tagName !== 'P') return false
    const content = element.textContent ?? ''
    if (!content.startsWith(`${speaker}: `)) return false
    const words = content.slice(speaker.length + 2)
    return typeof text === 'string' ? words === text : text.test(words)
  }

beforeEach(() => {
  ask.mockReset()
  window.localStorage.clear()
})

describe('AgentWidget', () => {
  it('shows the mascot with the chat closed, and invites a first question', () => {
    render(<AgentWidget />)

    expect(mascot()).toHaveAccessibleName('Ask Penny, your word helper')
    expect(mascot()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('ask me about a word')).toBeInTheDocument()
  })

  it('opens the chat with the cursor in the message box, and says it is not connected', async () => {
    const user = userEvent.setup()
    render(<AgentWidget />)

    await user.click(mascot())

    expect(mascot()).toHaveAttribute('aria-expanded', 'true')
    expect(messageBox()).toHaveFocus()
    expect(chat().getByText(said('Penny', /^Hi, I am Penny/))).toBeInTheDocument()
    expect(chat().getByText(/not connected yet/)).toBeInTheDocument()
    // Once opened, the "ask me" bubble does not come back, even after a reload.
    expect(screen.queryByText('ask me about a word')).not.toBeInTheDocument()
    expect(window.localStorage.getItem('vocab-notebook:agent-seen')).not.toBeNull()
  })

  it('sends a message with Enter and shows the reply', async () => {
    const user = userEvent.setup()
    let answer = (_reply: string) => {}
    ask.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    render(<AgentWidget />)
    await user.click(mascot())

    await user.type(messageBox(), 'What does petrichor mean?{Enter}')

    expect(ask).toHaveBeenCalledWith([{ role: 'user', content: 'What does petrichor mean?' }])
    expect(chat().getByText(said('You', 'What does petrichor mean?'))).toBeInTheDocument()
    expect(messageBox()).toHaveValue('')
    // While waiting: a thinking sign, and nothing else can be sent.
    expect(chat().getByLabelText('Penny is thinking')).toBeInTheDocument()

    answer('The smell of rain on dry earth.')

    expect(
      await chat().findByText(said('Penny', 'The smell of rain on dry earth.')),
    ).toBeInTheDocument()
    expect(chat().queryByLabelText('Penny is thinking')).not.toBeInTheDocument()
  })

  it('sends the whole conversation with each new message', async () => {
    const user = userEvent.setup()
    ask.mockResolvedValueOnce('First answer.').mockResolvedValueOnce('Second answer.')
    render(<AgentWidget />)
    await user.click(mascot())

    await user.type(messageBox(), 'one{Enter}')
    await chat().findByText(said('Penny', 'First answer.'))
    await user.type(messageBox(), 'two')
    await user.click(chat().getByRole('button', { name: 'Send' }))
    await chat().findByText(said('Penny', 'Second answer.'))

    expect(ask).toHaveBeenLastCalledWith([
      { role: 'user', content: 'one' },
      { role: 'assistant', content: 'First answer.' },
      { role: 'user', content: 'two' },
    ])
  })

  it('keeps a new line for Shift+Enter and does not send empty messages', async () => {
    const user = userEvent.setup()
    render(<AgentWidget />)
    await user.click(mascot())

    expect(chat().getByRole('button', { name: 'Send' })).toBeDisabled()
    await user.type(messageBox(), '   {Enter}')
    await user.type(messageBox(), 'a{Shift>}{Enter}{/Shift}b')

    expect(ask).not.toHaveBeenCalled()
    expect(messageBox()).toHaveValue('   a\nb')
  })

  it('offers first questions that send themselves, until the user has asked something', async () => {
    const user = userEvent.setup()
    ask.mockResolvedValue('Sure.')
    render(<AgentWidget />)
    await user.click(mascot())

    await user.click(chat().getByRole('button', { name: 'Quiz me' }))

    expect(ask).toHaveBeenCalledWith([{ role: 'user', content: 'Quiz me' }])
    await chat().findByText(said('Penny', 'Sure.'))
    expect(chat().queryByRole('button', { name: 'Explain a word' })).not.toBeInTheDocument()
  })

  it('shows why an answer failed and can try again without retyping', async () => {
    const user = userEvent.setup()
    ask
      .mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
      .mockResolvedValueOnce('Here you go.')
    render(<AgentWidget />)
    await user.click(mascot())

    await user.type(messageBox(), 'hello{Enter}')
    expect(await chat().findByRole('alert')).toHaveTextContent('Cannot reach the server.')

    await user.click(chat().getByRole('button', { name: 'Try again' }))

    expect(await chat().findByText(said('Penny', 'Here you go.'))).toBeInTheDocument()
    expect(ask).toHaveBeenLastCalledWith([{ role: 'user', content: 'hello' }])
    expect(chat().queryByRole('alert')).not.toBeInTheDocument()
  })

  it('closes with Escape, returns the focus to the mascot, and keeps the conversation', async () => {
    const user = userEvent.setup()
    ask.mockResolvedValue('Kept.')
    render(<AgentWidget />)
    await user.click(mascot())
    await user.type(messageBox(), 'remember this{Enter}')
    await chat().findByText(said('Penny', 'Kept.'))

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mascot()).toHaveFocus()

    await user.click(mascot())
    expect(chat().getByText(said('You', 'remember this'))).toBeInTheDocument()
  })

  describe('moving Penny', () => {
    /** Where Penny is on the screen: the `left` and `top` of the box around her, in pixels. */
    const place = () => {
      const box = mascot().parentElement!
      return { left: parseFloat(box.style.left), top: parseFloat(box.style.top) }
    }
    /** Presses on Penny, moves the pointer by (dx, dy) and lets go. */
    const drag = (dx: number, dy: number) => {
      fireEvent.pointerDown(mascot(), { button: 0, clientX: 40, clientY: 700 })
      fireEvent.pointerMove(mascot(), { clientX: 40 + dx, clientY: 700 + dy })
      fireEvent.pointerUp(mascot(), { clientX: 40 + dx, clientY: 700 + dy })
      // A browser sends a click after the release.
      fireEvent.click(mascot())
    }

    it('starts in the bottom-left corner', () => {
      render(<AgentWidget />)

      expect(place().left).toBe(16)
      // Standing on the bottom edge of the 768px-tall test window.
      expect(place().top).toBeCloseTo(768 - (56 * 204) / 80)
    })

    it('follows a drag, does not open the chat when let go, and remembers the place', () => {
      const { unmount } = render(<AgentWidget />)
      const start = place()

      drag(500, -300)

      expect(place().left).toBeCloseTo(start.left + 500)
      expect(place().top).toBeCloseTo(start.top - 300)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

      // After a reload she is where she was left.
      const moved = place()
      unmount()
      render(<AgentWidget />)
      expect(place().left).toBeCloseTo(moved.left)
      expect(place().top).toBeCloseTo(moved.top)
    })

    it('still opens the chat on a plain click, even after a drag', async () => {
      const user = userEvent.setup()
      render(<AgentWidget />)
      drag(200, -100)

      await user.click(mascot())

      expect(screen.getByRole('dialog', { name: 'Chat with Penny' })).toBeInTheDocument()
    })

    it('treats a tiny wobble of the pointer as a click, not a drag', () => {
      render(<AgentWidget />)
      const start = place()

      drag(3, 2)

      expect(place()).toEqual(start)
      expect(screen.getByRole('dialog', { name: 'Chat with Penny' })).toBeInTheDocument()
    })

    it('cannot be dragged off the screen', () => {
      render(<AgentWidget />)

      drag(5000, 5000)
      expect(place().left).toBeCloseTo(1024 - 56)
      expect(place().top).toBeCloseTo(768 - (56 * 204) / 80)

      drag(-9000, -9000)
      expect(place()).toEqual({ left: 0, top: 0 })
    })

    it('moves with the arrow keys', async () => {
      const user = userEvent.setup()
      render(<AgentWidget />)
      const start = place()
      mascot().focus()

      await user.keyboard('{ArrowRight}{ArrowRight}{ArrowUp}')

      expect(place().left).toBeCloseTo(start.left + 48)
      expect(place().top).toBeCloseTo(start.top - 24)
      expect(mascot()).toHaveAccessibleDescription('Drag to move, or use the arrow keys.')
    })
  })
})
