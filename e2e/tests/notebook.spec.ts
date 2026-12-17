import { expect, test } from '@playwright/test'
import { newAccount, signInInBrowser, signUpInBrowser } from './support'

test('a new account makes a topic, adds a word to it and finds it there', async ({ page }) => {
  await signUpInBrowser(page, newAccount())

  await test.step('make the first topic', async () => {
    await page.getByRole('button', { name: 'Create your first topic' }).click()
    const dialog = page.getByRole('dialog', { name: 'New topic' })
    await dialog.getByLabel('Name').fill('Travel')
    await dialog.getByRole('button', { name: 'Create topic' }).click()
    await expect(dialog).toBeHidden()
  })

  await test.step('open it', async () => {
    await page.getByRole('link', { name: /Travel/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Travel' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'No words in this topic yet' })).toBeVisible()
  })

  await test.step('add a word', async () => {
    await page.getByRole('button', { name: 'New word' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Word or phrase').fill('itinerary')
    await dialog.getByLabel('Meaning').fill('a plan of a journey')
    await dialog.getByRole('button', { name: 'Save word' }).click()
    await expect(dialog).toBeHidden()
  })

  await test.step('see it in the topic, also after a reload', async () => {
    await expect(page.getByText('itinerary')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Travel' })).toBeVisible()
    await expect(page.getByText('itinerary')).toBeVisible()
  })
})

test('signing out and back in returns to the same notebook', async ({ page }) => {
  const account = newAccount('Grace')
  await signUpInBrowser(page, account)
  await page.getByRole('button', { name: 'Create your first topic' }).click()
  const dialog = page.getByRole('dialog', { name: 'New topic' })
  await dialog.getByLabel('Name').fill('Food')
  await dialog.getByRole('button', { name: 'Create topic' }).click()
  await expect(page.getByRole('link', { name: /Food/ })).toBeVisible()

  await test.step('sign out', async () => {
    await page.getByRole('button', { name: `Account: ${account.email}` }).click()
    // The app does not wait for the server to forget the session; the test does, so the
    // cookie is surely gone before the next page is opened.
    const signedOut = page.waitForResponse('**/api/auth/sign-out')
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    expect((await signedOut).status()).toBe(204)
    // The notebook page may notice the sign-out first and add ?next=/app; both are fine.
    await expect(page).toHaveURL(/\/login(\?next=%2Fapp)?$/)
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  })

  await test.step('the notebook is closed while signed out', async () => {
    await page.goto('/app')
    await expect(page).toHaveURL(/\/login\?next=%2Fapp$/)
  })

  await test.step('sign in again', async () => {
    await signInInBrowser(page, account)
    await expect(page).toHaveURL(/\/app$/)
    await expect(page.getByRole('link', { name: /Food/ })).toBeVisible()
  })
})

test('a wrong password is refused', async ({ page, request }) => {
  const account = newAccount()
  expect((await request.post('/api/auth/sign-up', { data: account })).status()).toBe(201)

  await page.goto('/login')
  await signInInBrowser(page, { ...account, password: 'not the password' })
  await expect(page.getByText('Wrong email or password.')).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
})
