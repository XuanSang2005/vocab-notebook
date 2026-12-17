import { type ComponentType, lazy, type LazyExoticComponent } from 'react'

/**
 * A part of the app (a page's code) that could not be downloaded. Usually Inkling was updated
 * since the page was opened and the old files are gone, or the connection dropped. Trying the
 * same render again cannot help, as the browser remembers a failed download; reloading the
 * page fetches the current version. The error boundary (ErrorBoundary.tsx) offers just that.
 */
export class ChunkLoadError extends Error {
  constructor(cause: unknown) {
    super('A part of the app could not be downloaded.', { cause })
    this.name = 'ChunkLoadError'
  }
}

/** A page whose code is downloaded the first time it is drawn, or earlier with `preload()`. */
export type LazyPage = LazyExoticComponent<ComponentType> & {
  /** Starts downloading the page's code now, so it is ready when it is opened. Never throws. */
  preload: () => void
}

/**
 * Makes the component `name` of the module `load` imports into a page that is downloaded only
 * when needed, so a visitor of one page does not download all the others. Rendering it suspends
 * until the code is there: put a `<Suspense>` above it.
 *
 * `load` must be a plain `() => import('./SomePage.tsx')`, which is what tells the build to put
 * that page in a file of its own. A failed download becomes a `ChunkLoadError`, and a later
 * `preload()` may try again.
 */
export function lazyPage<K extends string, M extends Record<K, ComponentType>>(
  load: () => Promise<M>,
  name: K,
): LazyPage {
  let pending: Promise<M> | null = null
  function download(): Promise<M> {
    pending ??= load().catch((cause: unknown) => {
      pending = null
      throw new ChunkLoadError(cause)
    })
    return pending
  }

  const Page = lazy(async () => ({ default: (await download())[name] }))
  return Object.assign(Page, {
    preload() {
      download().catch(() => undefined)
    },
  })
}

/**
 * Calls `task` once the browser has nothing better to do, so a download meant for later does
 * not slow the page being opened. Returns a function that cancels it.
 */
export function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(task, { timeout: 3000 })
    return () => window.cancelIdleCallback(handle)
  }
  // Safari has no requestIdleCallback: wait for the page's own work to settle instead.
  const timer = setTimeout(task, 1500)
  return () => clearTimeout(timer)
}
