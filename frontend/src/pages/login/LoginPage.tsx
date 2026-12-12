import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { signIn } from '../../api/auth.ts'
import { ApiError } from '../../api/words.ts'
import { errorText, field, primaryButton } from '../../components/styles.ts'
import { Wordmark } from '../../components/Wordmark.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { MascotScene, type Mood, type Point } from './MascotScene.tsx'

/** Good enough to catch typos; the server has the final say on whether an address is real. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** How long the mascots celebrate before the notebook opens, in milliseconds. */
const CELEBRATION = 900

type Status = 'idle' | 'invalid' | 'sending' | 'done'

function checkEmail(email: string) {
  if (email.trim() === '') return 'Enter your email.'
  if (!EMAIL_SHAPE.test(email.trim())) return 'That does not look like an email address.'
  return null
}

function checkPassword(password: string) {
  return password === '' ? 'Enter your password.' : null
}

/** Roughly where the last typed character sits in a text field, so the mascots can watch it. */
function typingPoint(input: HTMLInputElement): Point {
  const box = input.getBoundingClientRect()
  const across = Math.min(input.value.length, 30) / 30
  return { x: box.left + 16 + across * (box.width - 32), y: box.top + box.height / 2 }
}

/**
 * The sign-in page, at /login. Full width: the form on one side, the mascots on the other
 * (above the form on narrow screens). The mascots' mood follows what happens in the form.
 */
export function LoginPage() {
  usePageTitle('Sign in')
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  /** Fields the user has filled in and left, or tried to send; only these show their error. */
  const [touched, setTouched] = useState({ email: false, password: false })
  const [focused, setFocused] = useState<'email' | 'password' | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [failure, setFailure] = useState<string | null>(null)
  const [attempts, setAttempts] = useState(0)
  const [gaze, setGaze] = useState<Point | null>(null)

  const emailInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)

  const emailError = touched.email ? checkEmail(email) : null
  const passwordError = touched.password ? checkPassword(password) : null

  // Open the notebook once the mascots have had their moment.
  useEffect(() => {
    if (status !== 'done') return
    const timer = setTimeout(() => navigate(paths.notebook), CELEBRATION)
    return () => clearTimeout(timer)
  }, [status, navigate])

  let mood: Mood = 'idle'
  if (status === 'done') mood = 'happy'
  else if (status === 'invalid') mood = 'sad'
  else if (focused === 'password') mood = showPassword ? 'peeking' : 'shy'
  else if (focused === 'email') mood = 'watching'

  /** Any edit clears the last failure, so the mascots cheer up again. */
  function startOver() {
    if (status === 'invalid') setStatus('idle')
    setFailure(null)
  }

  /** While the password is shown the mascots look at it; otherwise they have nothing to see. */
  function lookAtPassword(visible: boolean) {
    setGaze(visible && passwordInput.current ? typingPoint(passwordInput.current) : null)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (status === 'sending' || status === 'done') return

    setTouched({ email: true, password: true })
    setAttempts((n) => n + 1)
    const firstInvalid = checkEmail(email)
      ? emailInput
      : checkPassword(password)
        ? passwordInput
        : null
    if (firstInvalid) {
      setStatus('invalid')
      firstInvalid.current?.focus()
      return
    }

    setStatus('sending')
    setFailure(null)
    try {
      await signIn({ email: email.trim(), password })
      setStatus('done')
    } catch (cause) {
      setFailure(
        cause instanceof ApiError ? cause.message : 'Could not sign you in. Please try again.',
      )
      setStatus('invalid')
    }
  }

  const busy = status === 'sending' || status === 'done'

  return (
    <div
      data-paper
      className="grid min-h-svh bg-paper font-sans text-ink selection:bg-butter lg:grid-cols-2"
    >
      <MascotScene
        mood={mood}
        gaze={gaze}
        beat={attempts}
        className="h-56 sm:h-64 lg:order-last lg:h-auto"
      />

      <div className="flex flex-col px-6 py-6 sm:px-12 lg:px-16 xl:px-24">
        <Link
          to={paths.landing}
          aria-label="Vocab Notebook, home page"
          className="self-start rounded-full"
        >
          <Wordmark className="text-xl" />
        </Link>

        <main className="mx-auto my-auto w-full max-w-md py-10">
          <p className="-rotate-2 font-hand text-2xl text-grape">good to see you</p>
          <h1 className="mt-1 font-display text-[clamp(2.75rem,5vw,4rem)] leading-none font-[380] tracking-[-0.035em]">
            Welcome back
          </h1>
          <p className="mt-4 text-lg text-ink-soft">Sign in to open your notebook.</p>

          <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block font-medium">
                Email
              </label>
              <input
                ref={emailInput}
                id="login-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoFocus
                placeholder="you@example.com"
                value={email}
                aria-invalid={emailError !== null}
                aria-describedby={emailError ? 'login-email-error' : undefined}
                onChange={(event) => {
                  setEmail(event.target.value)
                  setGaze(typingPoint(event.target))
                  startOver()
                }}
                onFocus={(event) => {
                  setFocused('email')
                  setGaze(typingPoint(event.target))
                }}
                onBlur={() => {
                  setFocused(null)
                  setGaze(null)
                  // Leaving an empty field is not a mistake yet; that is only said on "Sign in".
                  if (email !== '') setTouched((fields) => ({ ...fields, email: true }))
                }}
                className={`${field} min-h-12`}
              />
              {emailError && (
                <p id="login-email-error" className={`${errorText} mt-1.5`}>
                  {emailError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block font-medium">
                Password
              </label>
              <div className="relative">
                <input
                  ref={passwordInput}
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  aria-invalid={passwordError !== null}
                  aria-describedby={passwordError ? 'login-password-error' : undefined}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    startOver()
                  }}
                  onFocus={() => {
                    setFocused('password')
                    lookAtPassword(showPassword)
                  }}
                  onBlur={() => {
                    setFocused(null)
                    setGaze(null)
                    if (password !== '') setTouched((fields) => ({ ...fields, password: true }))
                  }}
                  className={`${field} min-h-12 pr-20`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-controls="login-password"
                  // Keep the caret in the password field when the button is pressed with a mouse.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setShowPassword(!showPassword)
                    if (focused === 'password') lookAtPassword(!showPassword)
                  }}
                  className="absolute inset-y-1 right-1 min-w-16 rounded-xl px-3 text-sm font-medium text-[#5546d6] transition-colors duration-200 hover:bg-grape/10 focus-visible:outline-2 focus-visible:outline-grape"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {passwordError && (
                <p id="login-password-error" className={`${errorText} mt-1.5`}>
                  {passwordError}
                </p>
              )}
            </div>

            <div role="alert">{failure && <p className={errorText}>{failure}</p>}</div>

            <button type="submit" disabled={busy} className={`${primaryButton} min-h-13 text-lg`}>
              {status === 'sending' ? 'Signing in…' : status === 'done' ? 'Welcome!' : 'Sign in'}
            </button>
          </form>
        </main>

        <p className="text-sm text-ink-soft">© 2026 Vocab Notebook</p>
      </div>
    </div>
  )
}
