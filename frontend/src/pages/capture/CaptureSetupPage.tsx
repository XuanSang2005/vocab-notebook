import { useEffect, useRef, useState } from 'react'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { bookmarkletHref } from './bookmarklet.ts'

/**
 * /app/capture/setup: how to save words while reading on the web. Holds the "＋ Vocab
 * Notebook" bookmarklet, to be dragged to the bookmarks bar, and says how to use it.
 */
export function CaptureSetupPage() {
  usePageTitle('Save words from the web')
  const link = useRef<HTMLAnchorElement>(null)
  const [clickedHere, setClickedHere] = useState(false)

  // React refuses `javascript:` addresses in `href`, so the bookmarklet is put on the link
  // directly. It is built for this very address, so it opens the app the person is using.
  useEffect(() => {
    link.current?.setAttribute('href', bookmarkletHref(window.location.origin, paths.capture))
  }, [])

  return (
    <div className="mx-auto max-w-2xl pt-4">
      <h1 className="font-display text-4xl leading-tight font-[380] tracking-[-0.03em] sm:text-5xl">
        Save words from the web
      </h1>
      <ol className="mt-5 list-decimal space-y-2 pl-6 text-lg text-ink/80">
        <li>Drag the button below to your browser’s bookmarks bar.</li>
        <li>
          Reading any page, select a word and click the bookmark. The word and its sentence open
          here, ready to save.
        </li>
      </ol>

      <div className="mt-8 flex flex-wrap items-center gap-4">
        {/* Clicking it here would run it on this page; it is meant to be dragged away. */}
        <a
          ref={link}
          draggable
          onClick={(event) => {
            event.preventDefault()
            setClickedHere(true)
          }}
          className="inline-flex min-h-11 cursor-grab items-center rounded-full bg-grape px-5 py-2.5 font-medium text-white shadow-[0_12px_24px_-12px_rgba(109,92,232,0.7)] ring-4 ring-lilac/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape active:cursor-grabbing"
        >
          ＋ Vocab Notebook
        </a>
        <p role="status" className="text-ink-soft">
          {clickedHere
            ? 'Drag it to your bookmarks bar instead: clicked here, it has nothing to save.'
            : 'No bookmarks bar? Press Ctrl+Shift+B (⌘+Shift+B on a Mac).'}
        </p>
      </div>

      <p className="mt-10 text-ink-soft">
        On a phone, use the Share menu instead: share a page or the words you selected to Vocab
        Notebook once the app is on your home screen.
      </p>
    </div>
  )
}
