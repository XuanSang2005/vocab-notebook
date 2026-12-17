import { ALWAYS_ASK, cacheControlFor, FOREVER, isAppPage } from './frontend.rules'

describe('cacheControlFor', () => {
  it('keeps hashed assets forever', () => {
    expect(cacheControlFor('assets/index-abc123.js')).toBe(FOREVER)
    expect(cacheControlFor('/assets/index-abc123.css')).toBe(FOREVER)
    expect(cacheControlFor('assets\\font-abc123.woff2')).toBe(FOREVER)
  })

  it('has the browser ask again for the service worker, index.html and the rest', () => {
    expect(cacheControlFor('sw.js')).toBe(ALWAYS_ASK)
    expect(cacheControlFor('index.html')).toBe(ALWAYS_ASK)
    expect(cacheControlFor('manifest.webmanifest')).toBe(ALWAYS_ASK)
    expect(cacheControlFor('icons/icon-192.png')).toBe(ALWAYS_ASK)
  })
})

describe('isAppPage', () => {
  it('is true for the pages of the app', () => {
    expect(isAppPage('GET', '/')).toBe(true)
    expect(isAppPage('GET', '/app')).toBe(true)
    expect(isAppPage('GET', '/app/topics/42')).toBe(true)
    expect(isAppPage('HEAD', '/login')).toBe(true)
  })

  it('is false for the API, files and other methods', () => {
    expect(isAppPage('GET', '/api')).toBe(false)
    expect(isAppPage('GET', '/api/words')).toBe(false)
    expect(isAppPage('GET', '/favicon.ico')).toBe(false)
    expect(isAppPage('GET', '/assets/missing-abc.js')).toBe(false)
    expect(isAppPage('POST', '/app')).toBe(false)
  })

  it('treats an address that only starts like the API as a page', () => {
    expect(isAppPage('GET', '/apis')).toBe(true)
  })
})
