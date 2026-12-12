import { useOnline } from './useOnline.ts'

/**
 * A thin strip under the top bar while the device is offline, so a page that cannot load its
 * words explains itself. The app does not keep words for offline use: it only says why.
 * The live region is always there, so screen readers announce the strip when it appears.
 */
export function OfflineBanner() {
  const online = useOnline()

  return (
    <div role="status">
      {!online && (
        <p className="flex items-center justify-center gap-2 border-t border-ink/10 bg-butter/70 px-4 py-1.5 text-center text-sm text-ink">
          {/* A cloud with a line through it. */}
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            className="size-4 shrink-0 fill-none stroke-ink-soft stroke-[1.75]"
          >
            <path
              d="M6 15.5h7.5a3.5 3.5 0 0 0 .6-6.95A5 5 0 0 0 5.2 7.6 4 4 0 0 0 6 15.5ZM3 3l14 14"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>You&rsquo;re offline. Your words will be back as soon as you reconnect.</span>
        </p>
      )}
    </div>
  )
}
