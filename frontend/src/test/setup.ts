import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
})

// The helper is switched off in tests, so no test waits for (or calls) the AI by accident.
// A test that is about the helper mocks this module itself with what it needs.
vi.mock('../api/agent.ts', () => ({
  AGENT_CONNECTED: false,
  askAgent: vi.fn(),
  checkWord: vi.fn(async () => []),
}))
