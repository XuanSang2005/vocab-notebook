import { Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell.tsx'
import { HomePage } from './pages/home/HomePage.tsx'
import { LandingPage } from './pages/landing/LandingPage.tsx'
import { LoginPage } from './pages/login/LoginPage.tsx'
import { NotFoundPage } from './pages/not-found/NotFoundPage.tsx'
import { WordDetailPage } from './pages/word-detail/WordDetailPage.tsx'
import { WordFormPage } from './pages/word-form/WordFormPage.tsx'
import { paths } from './routes.ts'

/**
 * App shell. Decides which page to show; pages hold their own content.
 * Everything except the landing and sign-in pages is drawn inside <AppShell />.
 */
export function App() {
  return (
    <Routes>
      <Route path={paths.landing} element={<LandingPage />} />
      <Route path={paths.login} element={<LoginPage />} />
      <Route element={<AppShell />}>
        <Route path={paths.notebook} element={<HomePage />} />
        <Route path={paths.newWord} element={<WordFormPage />} />
        <Route path={paths.word(':id')} element={<WordDetailPage />} />
        <Route path={paths.editWord(':id')} element={<WordFormPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
