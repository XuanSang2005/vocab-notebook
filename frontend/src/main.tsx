import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/instrument-sans/wght-italic.css'
import '@fontsource-variable/caveat'
import { checkSession } from './api/auth.ts'
import { App } from './App.tsx'
import { preloadPageFor } from './pages/lazyPages.ts'
import { listenForInstallPrompt } from './pwa/installPrompt.ts'
import { registerServiceWorker } from './pwa/serviceWorker.ts'
import { UpdateToast } from './pwa/UpdateToast.tsx'
import './styles/global.css'

// Ask the server who is signed in. The top bar follows when it answers; the notebook pages
// wait for it before sending a person who seems signed out to the sign-in page.
void checkSession()

// Download the page being opened, and the top bar around it, side by side rather than one
// after the other once React reaches each.
preloadPageFor(window.location.pathname)

// The installable app: the service worker (production builds only) and the browser's offer to
// install, which the profile menu makes with "Install app".
registerServiceWorker()
listenForInstallPrompt()

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element in index.html')

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
      <UpdateToast />
    </BrowserRouter>
  </StrictMode>,
)
