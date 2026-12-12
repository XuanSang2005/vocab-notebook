import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { signIn } from '../../api/auth.ts'
import { ApiError } from '../../api/words.ts'
import { LoginPage } from './LoginPage.tsx'

vi.mock('../../api/auth.ts', () => ({ signIn: vi.fn() }))
const signInMock = vi.mocked(signIn)

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/app" element={<h1>Your words</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

const emailField = () => screen.getByLabelText('Email')
const passwordField = () => screen.getByLabelText('Password', { selector: 'input' })
const submit = () => screen.getByRole('button', { name: /sign in|signing in|welcome/i })
/** The line in the mascots' speech bubble, which shows their mood. */
const bubble = (text: string) => screen.getByText(text, { selector: 'text' })

describe('LoginPage', () => {
  beforeEach(() => {
    signInMock.mockReset()
    signInMock.mockResolvedValue()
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
})
