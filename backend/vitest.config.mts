import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // describe/it/expect/vi are global, so specs made by `nest generate` work as they are.
    globals: true,
    include: ['src/**/*.spec.ts'],
    // npm run test:coverage. A report only for now: no minimum is enforced.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/testing/**', 'src/integration/**', 'src/database/migrations/**'],
      reporter: ['text-summary', 'html', 'lcov'],
    },
  },
})
