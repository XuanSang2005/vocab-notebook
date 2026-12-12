import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { signIn, signUp } from '../../api/auth.ts'
import { ApiError } from '../../api/http.ts'
import { errorText, field, primaryButton } from '../../components/styles.ts'
import { Logo } from '../../components/Logo.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { MascotScene, type Mood, type Point } from './MascotScene.tsx'
import { SocialButtons } from './SocialButtons.tsx'
import { safeNextPath, socialFailureMessage } from './socialSignIn.ts'

/** Good enough to catch typos; the server has the final say on whether an address is real. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** How long the mascots celebrate before the notebook opens, in milliseconds. */
const CELEBRATION = 900

/** The same limits as the server (backend/src/auth/auth.rules.ts). */
const PASSWORD_MIN = 8
const PASSWORD_MAX = 128
const NAME_MAX = 120

type Status = 'idle' | 'invalid' | 'sending' | 'done'

/** Signing in to an account that exists, or making a new one. */
type Mode = 'sign-in' | 'sign-up'

/** What changes on the page between the two modes. */
const WORDING: Record<
  Mode,
  {
    title: string
    greeting: string
    heading: string
    lead: string
    submit: string
    sending: string
    switchQuestion: string
    switchAction: string
  }
> = {
  'sign-in': {
    title: 'Sign in',
    greeting: 'good to see you',
    heading: 'Welcome back',
    lead: 'Sign in to open your notebook.',
    submit: 'Sign in',
    sending: 'Signing in…',
    switchQuestion: 'New here?',
    switchAction: 'Create an account',
  },
  'sign-up': {
    title: 'Create account',
    greeting: 'nice to meet you',
    heading: 'Start your notebook',
    lead: 'Make an account to keep your words.',
    submit: 'Create account',
    sending: 'Creating account…',
    switchQuestion: 'Already have an account?',
    switchAction: 'Sign in',
  },
}

function checkName(name: string) {
  if (name.trim() === '') return 'Enter your name.'
  if (Array.from(name.trim()).length > NAME_MAX) {
    return `Your name can be at most ${NAME_MAX} characters.`
  }
  return null
}

function checkEmail(email: string) {
  if (email.trim() === '') return 'Enter your email.'
  if (!EMAIL_SHAPE.test(email.trim())) return 'That does not look like an email address.'
  return null
}

function checkPassword(password: string, mode: Mode) {
  if (password === '') return 'Enter your password.'
  // Only a new password must be long enough; an existing one is for the server to judge.
  if (mode === 'sign-up' && password.length < PASSWORD_MIN) {
    return `Use at least ${PASSWORD_MIN} characters.`
  }
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`
  return null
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
 *
 * There are two ways in: Google or Facebook (the buttons on top, a real sign-in handled by
 * the server), or the email form under them, which can also make a new account
 * ("Create an account", or /login?mode=sign-up).
 *
 * A notebook page that needs a signed-in person sends them here as /login?next=<that page>;
 * they are taken back there once signed in.
 */
export function LoginPage() {
  const navigate = useNavigate()
  // A sign-in with Google or Facebook that did not work comes back here with the reason
  // in the address: /login?error=cancelled&provider=google.
  const [searchParams] = useSearchParams()
  const socialFailure = socialFailureMessage(
    searchParams.get('error'),
    searchParams.get('provider'),
  )
  const next = safeNextPath(searchParams.get('next'))

  const [mode, setMode] = useState<Mode>(
    searchParams.get('mode') === 'sign-up' ? 'sign-up' : 'sign-in',
  )
  const wording = WORDING[mode]
  usePageTitle(wording.title)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  /** Fields the user has filled in and left, or tried to send; only these show their error. */
  const [touched, setTouched] = useState({ name: false, email: false, password: false })
  const [focused, setFocused] = useState<'name' | 'email' | 'password' | null>(null)
  // Coming back from a failed sign-in, the mascots are already sorry about it.
  const [status, setStatus] = useState<Status>(socialFailure ? 'invalid' : 'idle')
  const [failure, setFailure] = useState<string | null>(null)
  const [attempts, setAttempts] = useState(0)
  const [gaze, setGaze] = useState<Point | null>(null)

  const nameInput = useRef<HTMLInputElement>(null)
  const emailInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)

  const nameError = mode === 'sign-up' && touched.name ? checkName(name) : null
  const emailError = touched.email ? checkEmail(email) : null
  const passwordError = touched.password ? checkPassword(password, mode) : null

  // Open the notebook (or the page the person came from) once the mascots have had their moment.
  useEffect(() => {
    if (status !== 'done') return
    const timer = setTimeout(() => navigate(next ?? paths.notebook, { replace: true }), CELEBRATION)
    return () => clearTimeout(timer)
  }, [status, navigate, next])

  let mood: Mood = 'idle'
  if (status === 'done') mood = 'happy'
  else if (status === 'invalid') mood = 'sad'
  else if (focused === 'password') mood = showPassword ? 'peeking' : 'shy'
  else if (focused === 'email' || focused === 'name') mood = 'watching'

  /** Swaps between "Sign in" and "Create account". What was typed stays; old errors go. */
  function switchMode() {
    setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
    setTouched({ name: false, email: false, password: false })
    setFailure(null)
    if (status === 'invalid') setStatus('idle')
  }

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

    setTouched({ name: true, email: true, password: true })
    setAttempts((n) => n + 1)
    const firstInvalid =
      mode === 'sign-up' && checkName(name)
        ? nameInput
        : checkEmail(email)
          ? emailInput
          : checkPassword(password, mode)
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
      if (mode === 'sign-up') await signUp({ name: name.trim(), email: email.trim(), password })
      else await signIn({ email: email.trim(), password })
      setStatus('done')
    } catch (cause) {
      setFailure(
        cause instanceof ApiError
          ? cause.message
          : mode === 'sign-up'
            ? 'Could not make your account. Please try again.'
            : 'Could not sign you in. Please try again.',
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
          <Logo className="text-xl" />
        </Link>

        <main className="mx-auto my-auto w-full max-w-md py-10">
          <p className="-rotate-2 font-hand text-2xl text-grape">{wording.greeting}</p>
          <h1 className="mt-1 font-display text-[clamp(2.75rem,5vw,4rem)] leading-none font-[380] tracking-[-0.035em]">
            {wording.heading}
          </h1>
          <p className="mt-4 text-lg text-ink-soft">{wording.lead}</p>

          <div className="mt-8">
            <SocialButtons next={next} />
            {/* The reason is in the address when the page loads, so it is part of the page
                from the start and needs no empty live region waiting for it. */}
            {socialFailure && (
              <p role="alert" className={`${errorText} mt-3`}>
                {socialFailure}
              </p>
            )}
          </div>

          {/* A line with words in the middle, between the two ways to sign in. */}
          <p className="mt-6 flex items-center gap-4 text-sm text-ink-soft before:h-px before:flex-1 before:bg-ink/10 after:h-px after:flex-1 after:bg-ink/10">
            or use your email
          </p>

          <form
            noValidate
            onSubmit={handleSubmit}
            aria-label={wording.title}
            className="mt-6 flex flex-col gap-5"
          >
            {mode === 'sign-up' && (
              <div>
                <label htmlFor="login-name" className="mb-1.5 block font-medium">
                  Name
                </label>
                <input
                  ref={nameInput}
                  id="login-name"
                  type="text"
                  autoComplete="name"
                  autoFocus
                  placeholder="What should we call you?"
                  value={name}
                  aria-invalid={nameError !== null}
                  aria-describedby={nameError ? 'login-name-error' : undefined}
                  onChange={(event) => {
                    setName(event.target.value)
                    setGaze(typingPoint(event.target))
                    startOver()
                  }}
                  onFocus={(event) => {
                    setFocused('name')
                    setGaze(typingPoint(event.target))
                  }}
                  onBlur={() => {
                    setFocused(null)
                    setGaze(null)
                    if (name !== '') setTouched((fields) => ({ ...fields, name: true }))
                  }}
                  className={`${field} min-h-12`}
                />
                {nameError && (
                  <p id="login-name-error" className={`${errorText} mt-1.5`}>
                    {nameError}
                  </p>
                )}
              </div>
            )}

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
                autoFocus={mode === 'sign-in'}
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
                  autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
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

            <button
              type="submit"
              disabled={busy}
              aria-busy={status === 'sending'}
              className={`${primaryButton} min-h-13 text-lg`}
            >
              {status === 'sending'
                ? wording.sending
                : status === 'done'
                  ? 'Welcome!'
                  : wording.submit}
            </button>
          </form>

          <p className="mt-6 text-center text-ink-soft">
            {wording.switchQuestion}{' '}
            <button
              type="button"
              onClick={switchMode}
              disabled={busy}
              className="rounded-md font-medium text-[#5546d6] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:opacity-60"
            >
              {wording.switchAction}
            </button>
          </p>
        </main>

        <p className="text-sm text-ink-soft">© 2026 Vocab Notebook</p>
      </div>
    </div>
  )
}
