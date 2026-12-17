import { Suspense, useEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useMatch } from 'react-router'
import { useSession } from '../hooks/useSession.ts'
import { OfflineBanner } from '../pwa/OfflineBanner.tsx'
import { paths } from '../routes.ts'
import { AgentWidget } from './agent/AgentWidget.tsx'
import { PageErrorBoundary } from './ErrorBoundary.tsx'
import { PageLoading } from './Loading.tsx'
import { Logo } from './Logo.tsx'
import { useNewWord } from './newWord.ts'
import { NewWordProvider } from './NewWordProvider.tsx'
import { ProfileMenu } from './ProfileMenu.tsx'
import { primaryButton, quietButton } from './styles.ts'

/**
 * The frame around every notebook page: paper background, a full-width top bar (logo on the
 * left, the pages in the middle, "New word" and the account on the right) and a centred column
 * where the page (the route's `<Outlet />`) is drawn.
 *
 * A word can be added from any notebook page: the "New word" button or the `N` key opens the
 * pop-up. On a topic's page the new word starts in that topic. It is the app's only "New word"
 * pop-up: pages open it with `useNewWord` and show the saved word with `useWordSaved`.
 *
 * The library is open to everyone, so it can be shown to someone who is not signed in. They
 * get a "Sign in" link instead of the account, and no "New word" or Penny: those need an
 * account, and would only be refused.
 */
export function AppShell() {
  const { pathname, search } = useLocation()
  const signedIn = useSession() !== null
  const topicMatch = useMatch(paths.topic(':id'))
  const topicId = topicMatch?.params.id
  const currentTopicId = topicId && paths.topic(topicId) !== paths.unsorted ? topicId : null

  // Which of the four links the page belongs to. Every page that is not the review, the
  // statistics or part of the library lives under the topics.
  let section: 'topics' | 'review' | 'stats' | 'library' = 'topics'
  if (pathname === paths.review || pathname === paths.missed) section = 'review'
  else if (pathname === paths.stats) section = 'stats'
  else if (pathname === paths.library || pathname.startsWith(`${paths.library}/`)) {
    section = 'library'
  }

  return (
    <NewWordProvider pageTopicId={currentTopicId}>
      {signedIn && <NewWordShortcut />}
      <div
        data-paper
        className="relative min-h-svh bg-paper font-sans text-ink selection:bg-butter"
      >
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 bg-[radial-gradient(40%_35%_at_90%_0%,var(--color-lilac),transparent_70%),radial-gradient(35%_30%_at_0%_100%,var(--color-peach),transparent_70%)] opacity-60"
        />

        <header className="sticky top-0 z-40 border-b border-ink/10 bg-paper/85 backdrop-blur-xl">
          {/* Three columns; the outer two are equal, so the middle one sits at the true centre.
            As wide as the page below, so the logo and the account line up with its edges.
            A phone has no room for the four links between the logo and the account: there
            the links get a row of their own, under the logo and the account. */}
          <div className="mx-auto grid max-w-[100rem] grid-cols-[auto_1fr] grid-rows-[4.5rem_2.75rem] items-center gap-x-3 px-4 sm:h-[4.5rem] sm:grid-cols-[1fr_auto_1fr] sm:grid-rows-1 sm:px-8">
            <Link
              to={paths.notebook}
              aria-label="Inkling, your topics"
              className="justify-self-start rounded-xl"
            >
              {/* Phones get the mark alone; there is no room for the name beside the links. */}
              <span className="hidden sm:block">
                <Logo className="text-xl" />
              </span>
              <span className="sm:hidden">
                <Logo markOnly className="text-xl" />
              </span>
            </Link>

            <nav
              aria-label="Notebook"
              className="col-span-2 row-start-2 flex h-full items-stretch justify-around justify-self-stretch border-t border-ink/10 sm:col-span-1 sm:row-start-auto sm:gap-6 sm:justify-self-center sm:border-t-0"
            >
              <NavItem to={paths.notebook} current={section === 'topics'}>
                Topics
              </NavItem>
              <NavItem to={paths.review} current={section === 'review'}>
                Review
              </NavItem>
              <NavItem to={paths.stats} current={section === 'stats'}>
                Stats
              </NavItem>
              <NavItem to={paths.library} current={section === 'library'}>
                Library
              </NavItem>
            </nav>

            <div className="flex items-center gap-2 justify-self-end sm:gap-3">
              {signedIn ? (
                <>
                  <NewWordButton />
                  <ProfileMenu />
                </>
              ) : (
                // Back to this very page once signed in.
                <Link
                  to={paths.loginThenOpen(pathname + search)}
                  className={`${quietButton} min-h-11 px-3 py-2 text-sm whitespace-nowrap sm:px-4`}
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
          <OfflineBanner />
        </header>

        <main className="relative mx-auto w-full max-w-[100rem] px-4 pt-8 pb-14 sm:px-8 sm:pt-12">
          {/* A page still downloading, or one that broke, keeps the top bar above it. */}
          <PageErrorBoundary>
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </PageErrorBoundary>
        </main>

        {/* Penny, the helper, stands in the bottom-left corner of every notebook page. */}
        {signedIn && <AgentWidget />}
      </div>
    </NewWordProvider>
  )
}

/** The "New word" button of the top bar, with its `N` shortcut written on it. */
function NewWordButton() {
  const openNewWord = useNewWord()
  return (
    <button
      type="button"
      onClick={() => openNewWord()}
      aria-keyshortcuts="N"
      title="New word (N)"
      className={`${primaryButton} min-h-11 px-3.5 py-2 text-sm sm:px-4`}
    >
      <span aria-hidden className="text-base leading-none">
        +
      </span>
      <span className="sr-only sm:not-sr-only">New word</span>
      <kbd
        aria-hidden
        className="hidden rounded-md bg-white/15 px-1.5 font-sans text-xs leading-5 text-white/85 ring-1 ring-white/25 lg:inline-block"
      >
        N
      </kbd>
    </button>
  )
}

/** Opens the "New word" pop-up when `N` is pressed (see `useNewWordShortcut`). Draws nothing. */
function NewWordShortcut() {
  const openNewWord = useNewWord()
  useNewWordShortcut(() => openNewWord())
  return null
}

/** True when `target` takes typed text, so a key pressed there is not a shortcut. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !==
      null
  )
}

/**
 * Calls `open` when `N` is pressed on a notebook page, unless the person is typing, holds
 * Ctrl, Alt or ⌘ (those keys belong to the browser), or a pop-up is already open.
 */
function useNewWordShortcut(open: () => void) {
  const latestOpen = useRef(open)
  useEffect(() => {
    latestOpen.current = open
  })

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // `key` is missing on the keydown some browsers send for autofill.
      if (typeof event.key !== 'string' || event.key.toLowerCase() !== 'n') return
      if (event.repeat || event.defaultPrevented) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (isTyping(event.target) || isTyping(document.activeElement)) return
      if (document.querySelector('dialog[open]')) return
      // Otherwise the "n" would be typed into the pop-up's first field.
      event.preventDefault()
      latestOpen.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
}

/**
 * One link in the middle of the top bar. Each stands on its own, as tall as the bar; the page
 * being shown gets darker text and a line along the bar's bottom edge.
 */
function NavItem({ to, current, children }: { to: string; current: boolean; children: string }) {
  return (
    <Link
      to={to}
      aria-current={current ? 'page' : undefined}
      className={`relative flex items-center px-2 text-[0.9rem] whitespace-nowrap transition-colors duration-200 after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:origin-center after:rounded-full after:bg-grape after:transition-[scale] after:duration-300 after:ease-soft focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-grape sm:px-3 sm:text-[0.95rem] sm:after:inset-x-3 ${
        current
          ? 'font-medium text-ink after:scale-x-100'
          : 'text-ink-soft after:scale-x-0 hover:text-ink hover:after:scale-x-50'
      }`}
    >
      {children}
    </Link>
  )
}
