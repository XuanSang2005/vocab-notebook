import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AGENT_CONNECTED, askAgent, type AgentMessage } from '../../api/agent.ts'
import { ApiError } from '../../api/http.ts'
import { PencilMascot, type PencilMood } from './PencilMascot.tsx'
import { useDraggableSpot } from './useDraggableSpot.ts'

/** Remembered in the browser once the chat has been opened, so the "ask me" bubble stops. */
const SEEN_KEY = 'vocab-notebook:agent-seen'

/** How long Penny looks pleased after answering, in milliseconds. */
const HAPPY_TIME = 1600

/** First things to try, offered until the user has sent something. */
const SUGGESTIONS = ['Explain a word', 'Give me an example sentence', 'Quiz me']

const GREETING =
  'Hi, I am Penny. Ask me about any word: what it means, how to use it, or to quiz you.'

function hasSeenChat() {
  try {
    return window.localStorage.getItem(SEEN_KEY) !== null
  } catch {
    return true
  }
}

/**
 * The in-app helper: Penny the pencil stands in the bottom-left corner of every notebook
 * page; pressing her opens a small chat window beside her. She can be dragged anywhere on
 * the screen (or moved with the arrow keys) and stays where she is left. The conversation
 * is kept while the user moves between pages.
 *
 * The answers come from `askAgent` (api/agent.ts), which is where a real AI gets plugged in.
 */
export function AgentWidget() {
  const [open, setOpen] = useState(false)
  const [showHint, setShowHint] = useState(() => !hasSeenChat())
  const [messages, setMessages] = useState<AgentMessage[]>([])
  const [draft, setDraft] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [pleased, setPleased] = useState(false)

  const mascotButton = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const spot = useDraggableSpot()

  let mood: PencilMood = 'idle'
  if (waiting) mood = 'thinking'
  else if (failure) mood = 'sad'
  else if (pleased) mood = 'happy'

  // Opening the window puts the cursor in the message box.
  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  // Keep the newest message in view.
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages, waiting, failure, open])

  // Penny stops looking pleased after a moment.
  useEffect(() => {
    if (!pleased) return
    const timer = setTimeout(() => setPleased(false), HAPPY_TIME)
    return () => clearTimeout(timer)
  }, [pleased])

  function toggle() {
    // Letting go after a drag also counts as a click; that one must not open the chat.
    if (spot.wasDragged()) return
    setOpen(!open)
    if (showHint) {
      setShowHint(false)
      try {
        window.localStorage.setItem(SEEN_KEY, '1')
      } catch {
        // Without storage the bubble simply shows again next time.
      }
    }
  }

  function close() {
    setOpen(false)
    mascotButton.current?.focus()
  }

  /** Sends `conversation` (which ends with the user's message) and adds the reply. */
  async function send(conversation: AgentMessage[]) {
    setMessages(conversation)
    setWaiting(true)
    setFailure(null)
    try {
      const reply = await askAgent(conversation)
      setMessages([...conversation, { role: 'assistant', content: reply }])
      setPleased(true)
    } catch (cause) {
      setFailure(
        cause instanceof ApiError ? cause.message : 'Something went wrong. Please try again.',
      )
    } finally {
      setWaiting(false)
    }
  }

  function sendText(text: string) {
    const content = text.trim()
    if (content === '' || waiting) return
    setDraft('')
    void send([...messages, { role: 'user', content }])
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    sendText(draft)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter starts a new line. Enter while choosing a character in an
    // input method (Vietnamese, Japanese...) belongs to the input method.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      sendText(draft)
    }
  }

  return (
    <>
      {/* Penny herself: fixed on the screen, wherever she was last left. */}
      <div style={spot.mascotStyle} className="fixed z-30">
        <button
          ref={mascotButton}
          type="button"
          aria-expanded={open}
          aria-controls="agent-chat"
          aria-label={open ? 'Close the chat with Penny' : 'Ask Penny, your word helper'}
          aria-describedby="agent-move-hint"
          onClick={toggle}
          {...spot.handlers}
          // `touch-none`: on a touch screen, dragging her must not scroll the page.
          className={`block touch-none rounded-t-2xl select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-grape ${
            spot.dragging
              ? 'cursor-grabbing'
              : 'cursor-grab transition-[translate] duration-200 ease-soft hover:-translate-y-1'
          }`}
        >
          <PencilMascot mood={mood} className="w-11 sm:w-14" />
        </button>
        <p id="agent-move-hint" className="sr-only">
          Drag to move, or use the arrow keys.
        </p>

        {!open && showHint && !spot.dragging && (
          <p
            className={`pointer-events-none absolute bottom-24 hidden w-max animate-fade-up rounded-2xl bg-white px-3.5 py-2 font-hand text-xl leading-none text-grape shadow-[0_12px_30px_-14px_rgba(50,44,82,0.45)] ring-1 ring-ink/10 [animation-delay:1.2s] sm:block ${
              spot.hintOnRight ? 'left-full ml-2 rounded-bl-sm' : 'right-full mr-2 rounded-br-sm'
            }`}
          >
            ask me about a word
          </p>
        )}
      </div>

      {open && (
        <section
          id="agent-chat"
          role="dialog"
          aria-label="Chat with Penny"
          onKeyDown={(event) => {
            if (event.key === 'Escape') close()
          }}
          // Placed beside Penny, on the side with room (see useDraggableSpot).
          style={spot.panelStyle}
          className="fixed z-30 flex animate-fade-up flex-col overflow-hidden rounded-3xl bg-white shadow-[0_24px_60px_-24px_rgba(50,44,82,0.5)] ring-1 ring-ink/10 [animation-duration:0.25s]"
        >
          <header className="flex items-center justify-between gap-3 border-b border-ink/10 py-3 pr-3 pl-5">
            <div className="min-w-0">
              <h2 className="font-display text-lg leading-tight tracking-[-0.01em]">Penny</h2>
              <p className="text-xs text-ink-soft">
                {AGENT_CONNECTED ? 'Your word helper' : 'Your word helper · not connected yet'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              className="relative grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition-colors duration-200 before:absolute before:-inset-1 hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
            >
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                className="size-4 fill-none stroke-current stroke-[1.75]"
              >
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
              </svg>
            </button>
          </header>

          {/* `role="log"`: screen readers read new messages as they arrive. */}
          <div
            ref={log}
            role="log"
            aria-label="Messages"
            className="flex min-h-40 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-4 py-4"
          >
            <Bubble from="assistant">{GREETING}</Bubble>

            {messages.map((message, index) => (
              <Bubble key={index} from={message.role}>
                {message.content}
              </Bubble>
            ))}

            {waiting && (
              <p
                aria-label="Penny is thinking"
                className="flex w-fit gap-1 rounded-2xl rounded-bl-sm bg-lilac/50 px-3.5 py-3"
              >
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    aria-hidden
                    style={{ animationDelay: `${dot * 0.15}s` }}
                    className="size-1.5 animate-bounce rounded-full bg-grape/70"
                  />
                ))}
              </p>
            )}

            {failure && (
              <div role="alert" className="rounded-2xl bg-[#fde3e3] px-3.5 py-2.5 text-sm">
                <p className="text-[#b3261e]">{failure}</p>
                <button
                  type="button"
                  onClick={() => void send(messages)}
                  className="mt-1 min-h-9 font-medium text-[#b3261e] underline underline-offset-4"
                >
                  Try again
                </button>
              </div>
            )}

            {messages.length === 0 && (
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((suggestion) => (
                  <li key={suggestion}>
                    <button
                      type="button"
                      onClick={() => sendText(suggestion)}
                      className="min-h-9 rounded-full px-3 text-sm text-[#5546d6] ring-1 ring-grape/30 transition-colors duration-200 hover:bg-grape/10 focus-visible:outline-2 focus-visible:outline-grape"
                    >
                      {suggestion}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-ink/10 p-3">
            <label htmlFor="agent-message" className="sr-only">
              Message to Penny
            </label>
            <textarea
              ref={input}
              id="agent-message"
              rows={1}
              value={draft}
              placeholder="Ask about a word…"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              className="[field-sizing:content] max-h-28 min-h-11 flex-1 resize-none rounded-2xl bg-paper px-3.5 py-2.5 text-[0.95rem] leading-snug ring-1 ring-ink/10 placeholder:text-ink-soft/60 focus:ring-2 focus:ring-grape focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={waiting || draft.trim() === ''}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-grape text-white transition-[background-color,opacity] duration-200 hover:bg-[#5f4ee0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:opacity-40"
            >
              <svg
                aria-hidden
                viewBox="0 0 20 20"
                className="size-5 fill-none stroke-current stroke-[1.8]"
              >
                <path d="M10 16V4M5 9l5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </form>
        </section>
      )}
    </>
  )
}

/** One message: Penny's on the left in lilac, the user's on the right in purple. */
function Bubble({ from, children }: { from: AgentMessage['role']; children: string }) {
  return (
    <p
      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[0.95rem] leading-snug wrap-anywhere whitespace-pre-line ${
        from === 'user'
          ? 'self-end rounded-br-sm bg-grape text-white'
          : 'self-start rounded-bl-sm bg-lilac/50'
      }`}
    >
      {/* Screen readers hear who is speaking; sighted users see it from the side and colour. */}
      <span className="sr-only">{from === 'user' ? 'You: ' : 'Penny: '}</span>
      {children}
    </p>
  )
}
