import { useEffect, useRef } from 'react'

/**
 * A ref that is true while the component is on screen. An answer that arrives after the
 * learner left (Cancel, the top bar) checks it, so it neither changes state nor pulls them to
 * another page.
 */
export function useOnScreen() {
  const onScreen = useRef(true)
  useEffect(() => {
    onScreen.current = true
    return () => {
      onScreen.current = false
    }
  }, [])
  return onScreen
}
