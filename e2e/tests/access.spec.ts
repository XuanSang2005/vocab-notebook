import { expect, test } from '@playwright/test'
import { newAccount, seedTopicWithWord, signInInBrowser, signUpInBrowser } from './support'

test('a signed-out visitor is sent to sign in, then on to the page they asked for', async ({
  page,
}) => {
  const account = newAccount()
  expect((await page.request.post('/api/auth/sign-up', { data: account })).status()).toBe(201)
  // The sign-up above set a cookie in this browser; start signed out.
  await page.context().clearCookies()

  await page.goto('/app/stats')
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fstats$/)

  await signInInBrowser(page, account)
  await expect(page).toHaveURL(/\/app\/stats$/)
})

test('a session the server no longer knows (401) sends the person to sign in', async ({ page }) => {
  await signUpInBrowser(page, newAccount())
  // The browser still remembers who signed in, but the session cookie is gone, as when it
  // expires: the next API call answers 401.
  await page.context().clearCookies()

  await page.goto('/app/review')
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Freview$/)
})

test('the library opens signed out and shows shared topics', async ({ page, playwright }) => {
  const sharer = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL })
  const topicName = `Shared ${Date.now()}`
  const { topicId } = await seedTopicWithWord(sharer, newAccount('Sharer'), topicName, {
    term: 'serendipity',
    meaning: 'a happy accident',
  })
  const shared = await sharer.put(`/api/topics/${topicId}/publication`, {
    data: { description: 'Lucky words', sharedBy: 'Sharer' },
  })
  expect(shared.ok()).toBe(true)
  await sharer.dispose()

  await page.goto('/app/library')
  await expect(page).toHaveURL(/\/app\/library$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()

  await page.getByRole('link', { name: new RegExp(topicName) }).click()
  await expect(page.getByRole('heading', { level: 1, name: topicName })).toBeVisible()
  await expect(page.getByText('serendipity')).toBeVisible()
})
