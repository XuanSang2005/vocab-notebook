import { HomePage } from './pages/home/HomePage.tsx'
import { LandingPage } from './pages/landing/LandingPage.tsx'
import { NOTEBOOK_PATH } from './pages/landing/StartButton.tsx'

/** App shell. Decides which page to show; pages hold their own content. */
export function App() {
  const inNotebook = window.location.pathname.startsWith(NOTEBOOK_PATH)
  return inNotebook ? <HomePage /> : <LandingPage />
}
