/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { serviceWorker } from './vite-plugins/serviceWorker.ts'

// https://vite.dev/config/
export default defineConfig({
  // The service worker (installable app, offline start) is built only by `vite build`.
  plugins: [react(), tailwindcss(), serviceWorker({ entry: 'src/sw/sw.ts' })],
  resolve: {
    // The app reads the code it shares with the server from its TypeScript source, not from
    // the shared package's build (shared/dist), so the dev server reloads on a change there
    // and nothing has to be built first. tsconfig.app.json points the type checker there too.
    alias: {
      '@inkling/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
    },
  },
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
