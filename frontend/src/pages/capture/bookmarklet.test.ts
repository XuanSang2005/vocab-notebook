import { afterEach, describe, expect, it, vi } from 'vitest'
import { bookmarkletHref, sentenceAround } from './bookmarklet.ts'

/** `sentenceAround` with the selection given as the first place `word` appears in `text`. */
function around(text: string, word: string, max = 300) {
  const start = text.indexOf(word)
  return sentenceAround(text, start, start + word.length, max)
}

describe('sentenceAround', () => {
  it('finds the sentence that holds the selection', () => {
    const text = 'It rained all night. The street smelled of petrichor at dawn! Nobody minded.'
    expect(around(text, 'petrichor')).toBe('The street smelled of petrichor at dawn!')
  })

  it('works for the first and the last sentence', () => {
    const text = 'Serendipity struck. We met by chance?  Yes, by pure serendipity'
    expect(around(text, 'Serendipity')).toBe('Serendipity struck.')
    expect(around(text, 'pure')).toBe('Yes, by pure serendipity')
  })

  it('keeps closing quotes with the sentence and stops at line breaks', () => {
    const text = 'Heading\nShe said, “It was ephemeral.” Then she left.'
    expect(around(text, 'ephemeral')).toBe('She said, “It was ephemeral.”')
  })

  it('collapses white space', () => {
    expect(around('A  very\t\tquiet   morning.', 'quiet')).toBe('A very quiet morning.')
  })

  it('cuts a long sentence around the selection, at word ends', () => {
    const words = Array.from({ length: 80 }, (_, index) => `w${index}`)
    words[40] = 'target'
    const sentence = around(`${words.join(' ')}.`, 'target', 60)
    expect(sentence.length).toBeLessThanOrEqual(62)
    expect(sentence).toMatch(/^….* target .*…$/)
    // Never a piece of a word at either end.
    for (const part of sentence.replace(/…/g, '').split(' ')) {
      expect(part === 'target' || /^w\d+$/.test(part)).toBe(true)
    }
  })
})

describe('bookmarkletHref', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    window.getSelection()?.removeAllRanges()
    vi.restoreAllMocks()
  })

  /** Runs the bookmarklet the way a browser would and returns the address it opened. */
  function runBookmarklet() {
    const href = bookmarkletHref('https://vocab.example', '/app/capture')
    expect(href.startsWith('javascript:')).toBe(true)
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    // Run outside this module: the code sees only the globals, as it would on another site.
    const code = decodeURIComponent(href.slice('javascript:'.length))
    new Function(code)()
    expect(open).toHaveBeenCalledTimes(1)
    return new URL(open.mock.calls[0][0] as string)
  }

  it('opens the capture page with the selection, its sentence, and the page', () => {
    document.title = 'Weather words'
    document.body.innerHTML =
      '<article><p>It rained. The <em>street</em> smelled of petrichor at dawn. Nobody minded.</p></article>'
    const paragraph = document.querySelector('p')!
    const text = paragraph.childNodes[2] // " smelled of petrichor at dawn. Nobody minded."
    const offset = text.textContent!.indexOf('petrichor')
    const range = document.createRange()
    range.setStart(text, offset)
    range.setEnd(text, offset + 'petrichor'.length)
    window.getSelection()!.addRange(range)

    const opened = runBookmarklet()
    expect(opened.origin + opened.pathname).toBe('https://vocab.example/app/capture')
    expect(opened.searchParams.get('term')).toBe('petrichor')
    expect(opened.searchParams.get('context')).toBe('The street smelled of petrichor at dawn.')
    expect(opened.searchParams.get('url')).toBe(window.location.href)
    expect(opened.searchParams.get('title')).toBe('Weather words')
  })

  it('looks past inline elements for the paragraph', () => {
    document.body.innerHTML =
      '<div><p>First one. Then a <b>truly <i>rare</i></b> word here.</p></div>'
    const italic = document.querySelector('i')!
    const range = document.createRange()
    range.selectNodeContents(italic)
    window.getSelection()!.addRange(range)

    const opened = runBookmarklet()
    expect(opened.searchParams.get('term')).toBe('rare')
    expect(opened.searchParams.get('context')).toBe('Then a truly rare word here.')
  })

  it('opens the page with just the address when nothing is selected', () => {
    document.title = 'An article'
    document.body.innerHTML = '<p>Nothing selected.</p>'

    const opened = runBookmarklet()
    expect(opened.searchParams.has('term')).toBe(false)
    expect(opened.searchParams.has('context')).toBe(false)
    expect(opened.searchParams.get('url')).toBe(window.location.href)
    expect(opened.searchParams.get('title')).toBe('An article')
  })
})
