import { defineConfig } from 'vitest/config'

/**
 * The integration tests (npm run test:integration -w backend): the whole app against a real
 * PostgreSQL, named by TEST_DATABASE_URL. Without it every test is skipped. Not part of
 * `npm run test`, which needs no database.
 */
export default defineConfig({
  test: {
    globals: true,
    include: ['src/integration/**/*.integration.ts'],
    // Wipes the database and runs every migration once, before the first file.
    globalSetup: ['src/integration/global-setup.ts'],
    // The files share one database; one at a time keeps a failure easy to read.
    fileParallelism: false,
    // A real database (and the app starting for each file) is slower than the fakes.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
