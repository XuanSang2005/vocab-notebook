import { useEffect } from 'react'

/**
 * Sets the browser tab's title while a page is shown, as "<title> · Vocab Notebook".
 * When the page goes away the earlier title comes back, so the landing page keeps the one
 * written in index.html.
 */
export function usePageTitle(title: string) {
  useEffect(() => {
    const previous = document.title
    document.title = `${title} · Vocab Notebook`
    return () => {
      document.title = previous
    }
  }, [title])
}
