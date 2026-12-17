import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext, type Page } from '@playwright/test'

export interface Account {
  name: string
  email: string
  password: string
}

/** A new account's details. The email is unique, so tests never meet each other's data. */
export function newAccount(name = 'Ada'): Account {
  return { name, email: `${randomUUID()}@example.test`, password: 'correct horse battery' }
}

/** Makes the account through the sign-up form and waits for the notebook to open. */
export async function signUpInBrowser(page: Page, account: Account): Promise<void> {
  await page.goto('/login?mode=sign-up')
  await page.getByLabel('Name').fill(account.name)
  await page.getByLabel('Email').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/app$/)
}

/** Signs in through the form; the caller checks where the browser lands. */
export async function signInInBrowser(page: Page, account: Account): Promise<void> {
  await page.getByLabel('Email').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

/**
 * Makes the account and a topic with one word straight through the API, for tests that are
 * about something else. `request` keeps the session cookie the sign-up sets.
 */
export async function seedTopicWithWord(
  request: APIRequestContext,
  account: Account,
  topicName: string,
  word: { term: string; meaning: string },
): Promise<{ topicId: string }> {
  const signedUp = await request.post('/api/auth/sign-up', { data: account })
  expect(signedUp.status()).toBe(201)
  const topic = await request.post('/api/topics', { data: { name: topicName } })
  expect(topic.status()).toBe(201)
  const { id: topicId } = (await topic.json()) as { id: string }
  const added = await request.post('/api/words', { data: { ...word, topicId } })
  expect(added.status()).toBe(201)
  return { topicId }
}
