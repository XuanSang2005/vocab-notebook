import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // describe/it/expect/vi are global, so specs made by `nest generate` work as they are.
    globals: true,
    include: ['src/**/*.spec.ts'],
  },
})
