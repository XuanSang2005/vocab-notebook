import { useInstallApp } from './installPrompt.ts'

/**
 * "Install app" in the profile menu, for browsers that offer to install the app (Chrome, Edge).
 * Draws nothing elsewhere, or once the app is installed. `onChosen` closes the menu.
 */
export function InstallAppItem({ onChosen }: { onChosen: () => void }) {
  const install = useInstallApp()
  if (!install) return null

  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        onChosen()
        void install()
      }}
      className="group mt-1.5 flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-[0.95rem] font-medium transition-colors duration-200 hover:bg-lilac/30 hover:text-grape focus-visible:outline-2 focus-visible:outline-grape"
    >
      {/* An arrow down into a tray. */}
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className="size-[1.125rem] fill-none stroke-ink-soft stroke-[1.75] transition-colors duration-200 group-hover:stroke-grape"
      >
        <path
          d="M10 3.5v9M6.5 9l3.5 3.5L13.5 9M3.5 13v1.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Install app
    </button>
  )
}
