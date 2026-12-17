import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests: the built frontend (`vite preview`) and the built backend on a real
 * PostgreSQL, driven in Chromium. `npm run test:e2e` from the repository root.
 *
 * TEST_DATABASE_URL names the database. The tests only add accounts with random emails, but
 * its name must still contain "test" so a run can never write to a database with real words.
 * Ports default to ones no development server uses; E2E_API_PORT and E2E_WEB_PORT change them.
 *
 * The backend runs without ANTHROPIC_API_KEY, so Penny's routes answer 503: no test needs her.
 */
const databaseUrl = process.env.TEST_DATABASE_URL?.trim()
if (!databaseUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL to an empty PostgreSQL database whose name contains "test", e.g. ' +
      'postgres://postgres:postgres@localhost:5432/vocab_notebook_test',
  )
}
const databaseName = decodeURIComponent(new URL(databaseUrl).pathname.slice(1))
if (!/test/i.test(databaseName)) {
  throw new Error(`TEST_DATABASE_URL names "${databaseName}"; its name must contain "test".`)
}

const apiPort = Number(process.env.E2E_API_PORT ?? 3180)
const webPort = Number(process.env.E2E_WEB_PORT ?? 4180)
const isCI = Boolean(process.env.CI)

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${webPort}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    // The app's service worker would answer some requests from its cache; the tests want
    // every page and API call to reach the servers.
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // migration:run builds the backend first, so it is never stale.
      command: 'npm run migration:run -w backend && npm run start -w backend',
      cwd: '..',
      url: `http://localhost:${apiPort}/api/health`,
      env: {
        DATABASE_URL: databaseUrl,
        PORT: String(apiPort),
        SESSION_SECRET: 'e2e-tests-only',
        // Empty, not absent, so a key in backend/.env is not picked up: the AI stays off.
        ANTHROPIC_API_KEY: '',
      },
      // Never test whatever else happens to listen on the port.
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `npm run build -w frontend && npm run preview -w frontend -- --port ${webPort} --strictPort`,
      cwd: '..',
      url: `http://localhost:${webPort}`,
      env: { API_PROXY_TARGET: `http://localhost:${apiPort}` },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
})
