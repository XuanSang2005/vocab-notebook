import { describe, expect, it } from 'vitest'
import { chooseWindow, readReminder, REVIEW_PAGE } from './notifications.ts'

const ORIGIN = 'https://vocab.example'

/** A push message's data, as the worker gets it. */
const pushData = (value: unknown) => ({ json: () => value })

describe('readReminder', () => {
  it('shows what the server sent: a title, a line of text and where a tap leads', () => {
    const reminder = readReminder(
      pushData({ title: 'Time to review', body: '8 words are waiting', url: '/app/review' }),
      ORIGIN,
    )
    expect(reminder).toEqual({
      title: 'Time to review',
      body: '8 words are waiting',
      url: '/app/review',
    })
  })

  it('falls back to a plain reminder when the message is empty or not JSON', () => {
    const plain = {
      title: 'Time to review',
      body: 'Some words are waiting for you.',
      url: REVIEW_PAGE,
    }
    expect(readReminder(null, ORIGIN)).toEqual(plain)
    expect(
      readReminder(
        {
          json: () => {
            throw new SyntaxError('Unexpected token')
          },
        },
        ORIGIN,
      ),
    ).toEqual(plain)
    expect(readReminder(pushData({ title: 42, body: null }), ORIGIN)).toEqual(plain)
  })

  it('only ever leads to a page of the app itself', () => {
    const urlOf = (url: unknown) => readReminder(pushData({ url }), ORIGIN).url
    expect(urlOf('/app/review?topic=7')).toBe('/app/review?topic=7')
    expect(urlOf('https://evil.example/app')).toBe(REVIEW_PAGE)
    expect(urlOf('//evil.example/app')).toBe(REVIEW_PAGE)
    expect(urlOf('javascript:alert(1)')).toBe(REVIEW_PAGE)
    expect(urlOf(`${ORIGIN}/app/stats`)).toBe('/app/stats')
  })
})

describe('chooseWindow', () => {
  const window = (url: string, focused = false, visibilityState = 'hidden') => ({
    url,
    focused,
    visibilityState,
  })

  it('picks an open window of the app, the focused or visible one first', () => {
    const hidden = window(`${ORIGIN}/app`)
    const visible = window(`${ORIGIN}/app/topics/1`, false, 'visible')
    const focused = window(`${ORIGIN}/app/stats`, true, 'visible')
    expect(chooseWindow([hidden], ORIGIN)).toBe(hidden)
    expect(chooseWindow([hidden, visible], ORIGIN)).toBe(visible)
    expect(chooseWindow([hidden, visible, focused], ORIGIN)).toBe(focused)
  })

  it('finds none when no window of the app is open', () => {
    expect(chooseWindow([], ORIGIN)).toBeNull()
    expect(chooseWindow([window('https://elsewhere.example/app')], ORIGIN)).toBeNull()
  })
})
