import { describe, expect, it } from 'vitest'
import { chooseStrategy, type RequestFacts } from './routing.ts'

const ORIGIN = 'https://vocab.example'
const PRECACHED = new Set([
  '/index.html',
  '/assets/index-abc123.js',
  '/assets/index-def456.css',
  '/manifest.webmanifest',
  '/favicon.svg',
])

/** A GET request for `path` on the app's origin, made by a page (not opening one). */
function get(path: string, overrides: Partial<RequestFacts> = {}): RequestFacts {
  return { method: 'GET', url: new URL(path, ORIGIN).href, mode: 'cors', ...overrides }
}
const open = (path: string) => get(path, { mode: 'navigate' })
const strategy = (request: RequestFacts) => chooseStrategy(request, ORIGIN, PRECACHED)

describe('chooseStrategy', () => {
  it('always leaves the API to the network', () => {
    expect(strategy(get('/api/words'))).toBe('network')
    expect(strategy(get('/api/auth/session'))).toBe('network')
    expect(strategy(get('/api'))).toBe('network')
    expect(strategy(get('/api/words', { method: 'POST' }))).toBe('network')
  })

  it('never answers the Google and Facebook sign-in redirects', () => {
    expect(strategy(open('/api/auth/google'))).toBe('network')
    expect(strategy(open('/api/auth/google/callback?code=abc&state=xyz'))).toBe('network')
    expect(strategy(open('/api/auth/facebook/callback?code=abc'))).toBe('network')
  })

  it('opens every page of the app from the saved index.html', () => {
    for (const path of ['/', '/login?next=%2Fapp', '/app', '/app/topics/42', '/app/library/7']) {
      expect(strategy(open(path))).toBe('app-shell')
    }
  })

  it('opens the share target as a page of the app', () => {
    expect(strategy(open('/app/capture?title=Hi&text=serendipity&url=https%3A%2F%2Fx.y'))).toBe(
      'app-shell',
    )
  })

  it('leaves a file typed in the address bar to the network unless it was saved', () => {
    expect(strategy(open('/robots.txt'))).toBe('network')
    expect(strategy(open('/favicon.svg'))).toBe('precached')
  })

  it('answers the files saved at install from the cache', () => {
    expect(strategy(get('/assets/index-abc123.js'))).toBe('precached')
    expect(strategy(get('/assets/index-def456.css'))).toBe('precached')
    expect(strategy(get('/manifest.webmanifest'))).toBe('precached')
  })

  it('keeps other files under /assets once fetched, since their names change with them', () => {
    expect(strategy(get('/assets/caveat-latin-XYZ.woff2'))).toBe('immutable-asset')
  })

  it('leaves other files of ours, other sites and other methods to the network', () => {
    expect(strategy(get('/robots.txt'))).toBe('network')
    expect(strategy(get('https://lh3.googleusercontent.com/a/photo.jpg'))).toBe('network')
    expect(strategy(open('https://accounts.google.com/o/oauth2/v2/auth'))).toBe('network')
    expect(strategy(get('/assets/index-abc123.js', { method: 'HEAD' }))).toBe('network')
  })
})
