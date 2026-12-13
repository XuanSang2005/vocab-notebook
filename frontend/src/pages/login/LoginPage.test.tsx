import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { signIn, signUp } from '../../api/auth.ts'
import { ApiError } from '../../api/words.ts'
import { LoginPage } from './LoginPage.tsx'

// Only the email sign-in and sign-up are faked; the links to Google and Facebook are the real ones.
vi.mock('../../api/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/auth.ts')>()),
  signIn: vi.fn(),
  signUp: vi.fn(),
}))
const signInMock = vi.mocked(signIn)
const signUpMock = vi.mocked(signUp)

function renderLogin(path = '/login') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/app" element={<h1>Your words</h1>} />
        <Route path="/app/topics/:id" element={<h1>One topic</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

const emailField = () => screen.getByLabelText('Email')
const passwordField = () => screen.getByLabelText('Password', { selector: 'input' })
const submit = () => screen.getByRole('button', { name: /sign in|signing in|welcome/i })
/** The line in the mascots' speech bubble, which shows their mood. */
const bubble = (text: string, mustExist = true) =>
  mustExist
    ? screen.getByText(text, { selector: 'text' })
    : screen.queryByText(text, { selector: 'text' })

describe('LoginPage', () => {
  beforeEach(() => {
    signInMock.mockReset()
    signInMock.mockResolvedValue()
    signUpMock.mockReset()
    signUpMock.mockResolvedValue()
  })

  it('starts on the email field', () => {
    renderLogin()
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument()
    expect(emailField()).toHaveFocus()
  })

  it('shows what is missing and does not sign in', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.click(submit())

    expect(emailField()).toHaveAccessibleDescription('Enter your email.')
    expect(passwordField()).toHaveAccessibleDescription('Enter your password.')
    expect(emailField()).toHaveFocus()
    expect(signInMock).not.toHaveBeenCalled()
    expect(bubble('hmm, try again')).toBeInTheDocument()
  })

  it('rejects an email without the shape of an address', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.type(emailField(), 'not-an-email')
    await user.type(passwordField(), 'secret')
    await user.click(submit())

    expect(emailField()).toHaveAccessibleDescription('That does not look like an email address.')
    expect(signInMock).not.toHaveBeenCalled()
  })

  it('signs in with the trimmed email and opens the notebook', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.type(emailField(), '  me@example.com ')
    await user.type(passwordField(), 'secret')
    await user.click(submit())

    expect(signInMock).toHaveBeenCalledWith({ email: 'me@example.com', password: 'secret' })
    expect(await screen.findByRole('heading', { name: 'Your words' })).toBeInTheDocument()
  })

  it('shows the reason when signing in fails and keeps what was typed', async () => {
    signInMock.mockRejectedValue(new ApiError(401, 'Wrong email or password.'))
    const user = userEvent.setup()
    renderLogin()

    await user.type(emailField(), 'me@example.com')
    await user.type(passwordField(), 'wrong')
    await user.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.')
    expect(emailField()).toHaveValue('me@example.com')
    expect(passwordField()).toHaveValue('wrong')
    expect(submit()).toBeEnabled()
  })

  it('cannot be sent twice while signing in', async () => {
    let finish = () => {}
    signInMock.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    const user = userEvent.setup()
    renderLogin()

    await user.type(emailField(), 'me@example.com')
    await user.type(passwordField(), 'secret')
    await user.click(submit())

    expect(submit()).toBeDisabled()
    expect(submit()).toHaveTextContent('Signing in…')
    finish()
    expect(await screen.findByRole('heading', { name: 'Your words' })).toBeInTheDocument()
    expect(signInMock).toHaveBeenCalledTimes(1)
  })

  it('shows and hides the password', async () => {
    const user = userEvent.setup()
    renderLogin()

    expect(passwordField()).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(passwordField()).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(passwordField()).toHaveAttribute('type', 'password')
  })

  it('lets the mascots follow the form', async () => {
    const user = userEvent.setup()
    renderLogin()

    expect(bubble("who's there?")).toBeInTheDocument()
    await user.click(passwordField())
    expect(bubble("we won't look")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    await user.click(passwordField())
    expect(bubble('just a peek…')).toBeInTheDocument()
  })

  describe('with Google or Facebook', () => {
    it('links to the server, which sends the browser on to the provider', () => {
      renderLogin()
      const buttons = screen.getByRole('group', { name: /account you already have/i })

      const google = screen.getByRole('link', { name: 'Continue with Google' })
      const facebook = screen.getByRole('link', { name: 'Continue with Facebook' })

      expect(buttons).toContainElement(google)
      expect(buttons).toContainElement(facebook)
      expect(google).toHaveAttribute('href', '/api/auth/google')
      expect(facebook).toHaveAttribute('href', '/api/auth/facebook')
      // Nothing went wrong yet.
      expect(screen.queryByText(/sign you in with|not set up|cancelled/i)).not.toBeInTheDocument()
      expect(bubble('hmm, try again', false)).toBeNull()
    })

    it.each([
      [
        '?error=cancelled&provider=google',
        'You cancelled the Google sign-in, so you are not signed in.',
      ],
      [
        '?error=not-set-up&provider=facebook',
        'Signing in with Facebook is not set up on this server yet.',
      ],
      ['?error=failed&provider=facebook', 'Could not sign you in with Facebook. Please try again.'],
      // Whatever else the address says, the person learns that it did not work.
      ['?error=surprise', 'Could not sign you in with that account. Please try again.'],
    ])('says why a sign-in that came back with %s did not work', (query, message) => {
      renderLogin(`/login${query}`)

      expect(screen.getByText(message).closest('[role="alert"]')).toBeInTheDocument()
      expect(bubble('hmm, try again')).toBeInTheDocument()
      // The buttons are still there for another try.
      expect(screen.getByRole('link', { name: 'Continue with Google' })).toBeInTheDocument()
    })

    it('still signs in with the email form after a failed try', async () => {
      const user = userEvent.setup()
      renderLogin('/login?error=cancelled&provider=google')

      await user.type(emailField(), 'sang@example.com')
      await user.type(passwordField(), 'secret')
      await user.click(submit())

      expect(signInMock).toHaveBeenCalledWith({ email: 'sang@example.com', password: 'secret' })
    })
  })

  describe('coming from a notebook page (?next=)', () => {
    it('opens that page once signed in', async () => {
      const user = userEvent.setup()
      renderLogin(`/login?next=${encodeURIComponent('/app/topics/t1')}`)

      await user.type(emailField(), 'me@example.com')
      await user.type(passwordField(), 'secret')
      await user.click(submit())

      expect(await screen.findByRole('heading', { name: 'One topic' })).toBeInTheDocument()
    })

    it('opens the notebook instead when next leads off the app', async () => {
      const user = userEvent.setup()
      renderLogin(`/login?next=${encodeURIComponent('https://evil.example/app')}`)

      await user.type(emailField(), 'me@example.com')
      await user.type(passwordField(), 'secret')
      await user.click(submit())

      expect(await screen.findByRole('heading', { name: 'Your words' })).toBeInTheDocument()
    })

    it('passes the page on to Google and Facebook', () => {
      renderLogin(`/login?next=${encodeURIComponent('/app/topics/t1')}`)

      expect(screen.getByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
        'href',
        '/api/auth/google?next=%2Fapp%2Ftopics%2Ft1',
      )
    })
  })

  describe('creating an account', () => {
    const nameField = () => screen.getByLabelText('Name')
    const createButton = () => screen.getByRole('button', { name: /create account|creating/i })

    async function openCreateAccount() {
      const user = userEvent.setup()
      renderLogin()
      await user.click(screen.getByRole('button', { name: 'Create an account' }))
      return user
    }

    it('switches the form to a new account, with a name field first', async () => {
      await openCreateAccount()

      expect(
        screen.getByRole('heading', { level: 1, name: 'Start your notebook' }),
      ).toBeInTheDocument()
      expect(nameField()).toHaveFocus()
      expect(passwordField()).toHaveAttribute('autocomplete', 'new-password')
      expect(createButton()).toHaveTextContent('Create account')
    })

    it('starts there when the address says ?mode=sign-up', () => {
      renderLogin('/login?mode=sign-up')
      expect(nameField()).toBeInTheDocument()
    })

    it('makes the account with the trimmed name and email and opens the notebook', async () => {
      const user = await openCreateAccount()

      await user.type(nameField(), '  Ada ')
      await user.type(emailField(), ' ada@example.com ')
      await user.type(passwordField(), 'correct horse')
      await user.click(createButton())

      expect(signUpMock).toHaveBeenCalledWith({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'correct horse',
      })
      expect(signInMock).not.toHaveBeenCalled()
      expect(await screen.findByRole('heading', { name: 'Your words' })).toBeInTheDocument()
    })

    it('asks for a name and a password of at least 8 characters first', async () => {
      const user = await openCreateAccount()

      await user.type(emailField(), 'ada@example.com')
      await user.type(passwordField(), 'short')
      await user.click(createButton())

      expect(nameField()).toHaveAccessibleDescription('Enter your name.')
      expect(passwordField()).toHaveAccessibleDescription('Use at least 8 characters.')
      expect(nameField()).toHaveFocus()
      expect(signUpMock).not.toHaveBeenCalled()
    })

    it('shows the server’s reason and keeps what was typed', async () => {
      signUpMock.mockRejectedValue(
        new ApiError(409, 'There is already an account with this email. Sign in instead.'),
      )
      const user = await openCreateAccount()

      await user.type(nameField(), 'Ada')
      await user.type(emailField(), 'ada@example.com')
      await user.type(passwordField(), 'correct horse')
      await user.click(createButton())

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'There is already an account with this email. Sign in instead.',
      )
      expect(emailField()).toHaveValue('ada@example.com')
      expect(createButton()).toBeEnabled()
    })

    it('says it is working and cannot be sent twice', async () => {
      let finish = () => {}
      signUpMock.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
      const user = await openCreateAccount()

      await user.type(nameField(), 'Ada')
      await user.type(emailField(), 'ada@example.com')
      await user.type(passwordField(), 'correct horse')
      await user.click(createButton())

      expect(createButton()).toBeDisabled()
      expect(createButton()).toHaveTextContent('Creating account…')
      finish()
      expect(await screen.findByRole('heading', { name: 'Your words' })).toBeInTheDocument()
      expect(signUpMock).toHaveBeenCalledTimes(1)
    })

    it('goes back to signing in, keeping the email', async () => {
      const user = await openCreateAccount()
      await user.type(emailField(), 'ada@example.com')

      await user.click(screen.getByRole('button', { name: 'Sign in' }))

      expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument()
      expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
      expect(emailField()).toHaveValue('ada@example.com')
    })
  })
})
