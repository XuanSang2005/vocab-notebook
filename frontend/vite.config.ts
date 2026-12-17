/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { serviceWorker } from './vite-plugins/serviceWorker.ts'

// https://vite.dev/config/
export default defineConfig({
  // The service worker (installable app, offline start) is built only by `vite build`.
  plugins: [react(), tailwindcss(), serviceWorker({ entry: 'src/sw/sw.ts' })],
  server: {
    // Requests to /api go to the backend during development. The Host header is passed on
    // as it is (`changeOrigin: false`), so the backend knows the address the browser used
    // and can send it back there after a sign-in with Google or Facebook.
    // `vite preview` uses the same proxy. API_PROXY_TARGET points it at a backend on another
    // port, as the end-to-end tests do.
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000',
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // npm run test:coverage. A report only for now: no minimum is enforced.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/test/**'],
      reporter: ['text-summary', 'html', 'lcov'],
    },
  },
})
