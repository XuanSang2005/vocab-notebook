import Anthropic from '@anthropic-ai/sdk'
import type { Provider } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AI_DEFAULTS } from './ai.rules'

/** The name under which the Anthropic client is handed to AiService, its only user. */
export const AI_CLIENT = Symbol('AI_CLIENT')

/**
 * Builds the Anthropic client from the key in backend/.env (ANTHROPIC_API_KEY).
 * Without a key the SDK looks for other credentials on the machine (for example
 * `ant auth login`); if there are none, calls fail and the helper answers 503.
 *
 * A learner waits for most answers, so a request gives up after AI_DEFAULTS.timeoutMs rather
 * than the SDK's ten minutes; the SDK retries busy and failed requests itself.
 *
 * The specs replace this provider with a fake, so they never call the real API.
 */
export const aiClientProvider: Provider = {
  provide: AI_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const apiKey = config.get<string>('ANTHROPIC_API_KEY')?.trim()
    const options = { timeout: AI_DEFAULTS.timeoutMs, maxRetries: AI_DEFAULTS.maxRetries }
    return apiKey ? new Anthropic({ ...options, apiKey }) : new Anthropic(options)
  },
}
