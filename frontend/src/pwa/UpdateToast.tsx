import { useState } from 'react'
import { primaryButton } from '../components/styles.ts'
import { applyUpdate, useUpdateReady } from './serviceWorker.ts'

/**
 * A small card in the bottom-right corner when a new version of the app has been downloaded:
 * "Reload" switches to it. It waits for the person rather than reloading by itself, so nothing
 * they are typing is lost. "Not now" hides it until the next visit.
 */
export function UpdateToast() {
  const ready = useUpdateReady()
  const [dismissed, setDismissed] = useState(false)

  return (
    <div role="status" className="fixed right-4 bottom-4 z-50 sm:right-8 sm:bottom-8">
      {ready && !dismissed && (
        <div className="flex max-w-[calc(100vw-2rem)] animate-fade-up items-center gap-3 rounded-full bg-white py-1.5 pr-1.5 pl-5 font-sans text-sm text-ink shadow-[0_24px_48px_-20px_rgba(109,92,232,0.45)] ring-1 ring-ink/10 [animation-duration:0.3s]">
          <span>A new version is ready</span>
          <button
            type="button"
            onClick={applyUpdate}
            className={`${primaryButton} min-h-9 px-4 py-1.5 text-sm`}
          >
            Reload
          </button>
          <button
            type="button"
            aria-label="Not now"
            title="Not now"
            onClick={() => setDismissed(true)}
            className="grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition-colors duration-200 hover:bg-lilac/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-4 fill-none stroke-current stroke-2"
            >
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}
    </div>
  )
}
