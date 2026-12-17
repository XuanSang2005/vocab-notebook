import { useEffect, useRef, useState } from 'react'
import { Link, useMatch, useNavigate } from 'react-router'
import { signOut } from '../api/auth.ts'
import { useSession } from '../hooks/useSession.ts'
import { InstallAppItem } from '../pwa/InstallAppItem.tsx'
import { ReminderItem } from '../pwa/ReminderItem.tsx'
import { paths } from '../routes.ts'
import { ExportDialog } from './import-export/ExportDialog.tsx'
import { ImportDialog } from './import-export/ImportDialog.tsx'
import { quietButton } from './styles.ts'

/**
 * The right end of the top bar: who is signed in, with a small menu (saving words from the
 * web, installing the app, review reminders, importing and exporting words, signing out).
 * Shows a "Sign in" link when nobody is.
 */
export function ProfileMenu() {
  const session = useSession()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  /** Which pop-up the menu opened, if any. */
  const [dialog, setDialog] = useState<'import' | 'export' | null>(null)
  // On a topic's page, words are imported into that topic at first.
  const topicId = useMatch(paths.topic(':id'))?.params.id
  const pageTopicId = topicId && paths.topic(topicId) !== paths.unsorted ? topicId : null
  const wrapper = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)

  // While the menu is open: a click elsewhere or the Escape key closes it.
  useEffect(() => {
    if (!open) return
    const closeFromOutside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    document.addEventListener('pointerdown', closeFromOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeFromOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  if (!session) {
    return (
      <Link
        to={paths.login}
        className={`${quietButton} min-h-11 px-3 py-2 text-sm whitespace-nowrap sm:px-4`}
      >
        Sign in
      </Link>
    )
  }

  // Google and Facebook give a name. From the email form there is only the address:
  // "sang@example.com" is shown as "sang". Either way its first letter goes in the round badge.
  const name = session.name ?? (session.email?.split('@')[0] || session.email || 'You')
  const initial = name.charAt(0).toUpperCase()
  const avatarUrl = session.avatarUrl ?? null

  return (
    <div ref={wrapper} className="relative">
      {/* A white pill with a thin outline, like the app's other quiet buttons. */}
      <button
        ref={toggle}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${session.email ?? name}`}
        onClick={() => setOpen(!open)}
        className={`flex min-h-11 items-center gap-2 rounded-full bg-white py-1 pr-3 pl-1 ring-1 transition-shadow duration-200 hover:ring-grape/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${open ? 'ring-grape/50' : 'ring-ink/10'}`}
      >
        <Badge initial={initial} avatarUrl={avatarUrl} className="size-9 text-lg" />
        <span className="hidden max-w-36 truncate text-sm font-medium sm:block">{name}</span>
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className={`size-4 fill-none stroke-ink-soft stroke-[1.75] transition-[rotate] duration-200 ${open ? 'rotate-180' : ''}`}
        >
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account"
          className="absolute top-full right-0 mt-2.5 w-72 max-w-[calc(100vw-2rem)] animate-fade-up rounded-3xl bg-white p-2 shadow-[0_24px_48px_-20px_rgba(109,92,232,0.45)] ring-1 ring-ink/10 [animation-duration:0.2s]"
        >
          {/* Who is signed in, on a tinted panel of its own. */}
          <div className="flex items-center gap-3 rounded-2xl bg-lilac/30 p-3">
            <Badge initial={initial} avatarUrl={avatarUrl} className="size-11 text-xl" />
            <p className="min-w-0">
              <span className="sr-only">Signed in as </span>
              <span className="block truncate font-medium">{name}</span>
              {session.email && (
                <span className="block text-sm leading-snug wrap-anywhere text-ink-soft">
                  {session.email}
                </span>
              )}
            </p>
          </div>

          <Link
            to={paths.captureSetup}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="group mt-1.5 flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-[0.95rem] font-medium transition-colors duration-200 hover:bg-lilac/30 hover:text-grape focus-visible:outline-2 focus-visible:outline-grape"
          >
            <svg
              aria-hidden
              viewBox="0 0 20 20"
              className="size-[1.125rem] fill-none stroke-ink-soft stroke-[1.75] transition-colors duration-200 group-hover:stroke-grape"
            >
              <path
                d="M6 3.5h8a1 1 0 0 1 1 1v12l-5-3.5-5 3.5v-12a1 1 0 0 1 1-1zM10 6.5v4M8 8.5h4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Save words from the web
          </Link>
          <InstallAppItem onChosen={() => setOpen(false)} />
          <ReminderItem />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              setDialog('import')
            }}
            className={menuItem}
          >
            <svg aria-hidden viewBox="0 0 20 20" className={menuIcon}>
              <path
                d="M10 3v9.5M6.5 9 10 12.5 13.5 9M4 13.5v1a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Import words
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              setDialog('export')
            }}
            className={menuItem}
          >
            <svg aria-hidden viewBox="0 0 20 20" className={menuIcon}>
              <path
                d="M10 12.5V3M6.5 6.5 10 3l3.5 3.5M4 13.5v1a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Export all words
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void signOut()
              setOpen(false)
              navigate(paths.login)
            }}
            className="group mt-1.5 flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-[0.95rem] font-medium transition-colors duration-200 hover:bg-lilac/30 hover:text-grape focus-visible:outline-2 focus-visible:outline-grape"
          >
            <svg
              aria-hidden
              viewBox="0 0 20 20"
              className="size-[1.125rem] fill-none stroke-ink-soft stroke-[1.75] transition-colors duration-200 group-hover:stroke-grape"
            >
              <path
                d="M8 3.5H5.5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2H8M13 6.5l3.5 3.5-3.5 3.5M16.5 10H8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Sign out
          </button>
        </div>
      )}

      <ImportDialog
        open={dialog === 'import'}
        onClose={() => setDialog(null)}
        defaultTopicId={pageTopicId}
      />
      <ExportDialog open={dialog === 'export'} onClose={() => setDialog(null)} scope="all" />
    </div>
  )
}

/** A line of the menu, and its icon. */
const menuItem =
  'group mt-1.5 flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-[0.95rem] font-medium transition-colors duration-200 hover:bg-lilac/30 hover:text-grape focus-visible:outline-2 focus-visible:outline-grape'
const menuIcon =
  'size-[1.125rem] fill-none stroke-ink-soft stroke-[1.75] transition-colors duration-200 group-hover:stroke-grape'

interface BadgeProps {
  initial: string
  /** The person's picture, when Google or Facebook gave one. */
  avatarUrl: string | null
  className: string
}

/**
 * The round badge: the person's picture, or the first letter of their name on the app's
 * peach-to-lilac wash. The letter also stands in when the picture does not load (Facebook's
 * picture addresses stop working after a while).
 */
function Badge({ initial, avatarUrl, className }: BadgeProps) {
  // The address that failed, so a new picture after the next sign-in gets its own try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  if (avatarUrl && avatarUrl !== failedUrl) {
    return (
      <img
        src={avatarUrl}
        alt=""
        // Google refuses the picture to some pages that say where they are.
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(avatarUrl)}
        className={`shrink-0 rounded-full object-cover ${className}`}
      />
    )
  }

  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,var(--color-peach),var(--color-lilac))] font-display leading-none text-ink ${className}`}
    >
      {initial}
    </span>
  )
}
