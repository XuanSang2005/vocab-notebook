/**
 * The "＋ Vocab Notebook" bookmarklet: a bookmark whose address is a small script. Clicked on
 * any web page, it takes the words the reader selected and the sentence around them, and opens
 * the app's capture page (/app/capture?term=…&context=…&url=…&title=…) in a new tab.
 *
 * The script is written here as plain functions and turned into a `javascript:` address with
 * `Function.prototype.toString` (see `bookmarkletHref`). That only works because the functions
 * that go into it are self-contained: they use nothing from this module or any other, only
 * their parameters and the browser's globals. Keep it that way when changing them; the tests
 * run the finished address in a page to make sure.
 */

/**
 * The sentence of `text` that holds the characters from `start` to `end` (the selection), with
 * its white space collapsed. A sentence ends at ".", "!", "?" or "…" followed by a space (closing
 * quotes and brackets stay with it), or at a line break. A sentence longer than `max`
 * characters is cut to `max` around the selection, at word ends, with "…" where it was cut.
 *
 * Self-contained: it goes into the bookmarklet as it is.
 */
export function sentenceAround(text: string, start: number, end: number, max: number): string {
  const ends = /[.!?…]["'”’)\]]*\s|\n/g
  let from = 0
  let to = text.length
  let match: RegExpExecArray | null
  while ((match = ends.exec(text))) {
    const stop = match.index + match[0].length
    if (stop <= start) {
      from = stop
    } else if (match.index >= end) {
      to = match.index + match[0].trimEnd().length
      break
    }
  }

  const collapse = (part: string) => part.replace(/\s+/g, ' ')
  const sentence = collapse(text.slice(from, to)).trim()
  if (sentence.length <= max) return sentence

  // Too long: keep `max` characters with the selection in the middle.
  const selectionStart = collapse(text.slice(from, start)).trimStart().length
  const selectionEnd = Math.min(
    sentence.length,
    selectionStart + collapse(text.slice(start, end)).length,
  )
  let low = Math.max(0, selectionStart - Math.floor((max - (selectionEnd - selectionStart)) / 2))
  const high = Math.min(sentence.length, low + max)
  low = Math.max(0, high - max)
  let cutFrom = low
  let cutTo = high
  // Cut between words, never into the selection.
  if (cutFrom > 0) {
    const space = sentence.indexOf(' ', cutFrom)
    if (space !== -1 && space < selectionStart) cutFrom = space + 1
  }
  if (cutTo < sentence.length) {
    const space = sentence.lastIndexOf(' ', cutTo)
    if (space >= selectionEnd) cutTo = space
  }
  return `${cutFrom > 0 ? '…' : ''}${sentence.slice(cutFrom, cutTo).trim()}${cutTo < sentence.length ? '…' : ''}`
}

/**
 * What the bookmarklet does on the page it is clicked on: reads the selection, finds the
 * sentence around it in the paragraph (or other block) that holds it, and opens
 * `<captureUrl>?term=…&context=…&url=…&title=…` in a new tab. With nothing selected it opens
 * the capture page with just the page's address and title, so the word can be typed there.
 *
 * It runs on a click, so popup blockers let the new tab through; if one is blocked anyway,
 * the current tab goes to the capture page instead.
 *
 * Self-contained, like `sentenceAround` (which it is given, for the same reason).
 */
export function captureSelection(captureUrl: string, findSentence: typeof sentenceAround): void {
  const selection = window.getSelection()
  const term = selection ? selection.toString().replace(/\s+/g, ' ').trim() : ''
  let context = ''
  if (term && selection && selection.rangeCount > 0) {
    const range = selection.getRangeAt(0)
    // The nearest element around the selection that is not drawn inline: its paragraph.
    let block: Node | null = range.commonAncestorContainer
    while (block && block.nodeType !== 1) block = block.parentNode
    while (
      block &&
      block !== document.body &&
      block.parentElement &&
      getComputedStyle(block as Element).display.indexOf('inline') === 0
    ) {
      block = block.parentElement
    }
    if (block) {
      const before = document.createRange()
      before.selectNodeContents(block)
      before.setEnd(range.startContainer, range.startOffset)
      const start = before.toString().length
      context = findSentence(block.textContent || '', start, start + range.toString().length, 300)
    }
  }

  const params = new URLSearchParams()
  if (term) params.set('term', term.slice(0, 120))
  if (context) params.set('context', context)
  params.set(
    'url',
    location.href.length > 1000 ? location.origin + location.pathname : location.href,
  )
  if (document.title) params.set('title', document.title.trim().slice(0, 120))
  // The address must stay short enough to survive a trip through the sign-in page.
  let address = `${captureUrl}?${params}`
  if (address.length > 1900) {
    params.delete('title')
    address = `${captureUrl}?${params}`
  }
  if (address.length > 1900) {
    params.delete('context')
    address = `${captureUrl}?${params}`
  }
  if (!window.open(address, '_blank')) location.href = address
}

/**
 * The `javascript:` address of the bookmarklet, for the app found at `origin` (for example
 * `window.location.origin`). Built from the source of the two functions above, so it is the
 * same code that the tests run.
 *
 * React refuses `javascript:` addresses in `href`, so put this on the link through the DOM.
 */
export function bookmarkletHref(origin: string, capturePath: string): string {
  const code = `void (${captureSelection.toString()})(${JSON.stringify(origin + capturePath)},${sentenceAround.toString()})`
  return `javascript:${encodeURIComponent(code)}`
}
