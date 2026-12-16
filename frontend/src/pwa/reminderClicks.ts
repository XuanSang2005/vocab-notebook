/** The part of `navigator.serviceWorker` this needs. */
type Container = Pick<ServiceWorkerContainer, 'addEventListener'>

/**
 * When a review reminder is tapped while the app is open, the service worker focuses the
 * window and sends it `{ type: 'OPEN_PAGE', url }` (see src/sw/sw.ts). This goes there the
 * way a link in the app would: the address changes and the router, which listens for
 * `popstate`, draws the page. No reload, so nothing else open in the app is lost.
 *
 * Only paths of the app itself are followed.
 */
export function followReminderClicks(container: Container): void {
  container.addEventListener('message', (event) => {
    const data = (event as MessageEvent).data as { type?: unknown; url?: unknown } | null
    if (data?.type !== 'OPEN_PAGE' || typeof data.url !== 'string') return
    if (!data.url.startsWith('/') || data.url.startsWith('//')) return

    const here = window.location.pathname + window.location.search
    if (here === data.url) return
    window.history.pushState(null, '', data.url)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
}
