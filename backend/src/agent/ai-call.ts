import Anthropic from '@anthropic-ai/sdk'
import { BadGatewayException, type Logger, ServiceUnavailableException } from '@nestjs/common'

/**
 * Running one call to the AI, for the services that live beside AgentService. It is the same
 * mapping as AgentService's own `ask`, in a file of its own so new routes can use it without
 * editing that service (which several features add to at once); the two can be merged later.
 */

/**
 * Runs `call` and turns the AI's failures into answers the app can give. The real reason
 * goes to the server log; the browser only learns that the helper is unavailable.
 */
export async function askAi<T>(logger: Logger, call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      logger.error('The AI key was rejected. Check ANTHROPIC_API_KEY in backend/.env.')
      throw new ServiceUnavailableException('The helper is not available right now.')
    }
    if (error instanceof Anthropic.RateLimitError) {
      logger.warn('The AI is rate limited.')
      throw new ServiceUnavailableException('The helper is busy. Try again in a moment.')
    }
    if (error instanceof Anthropic.APIConnectionError) {
      logger.error(`Cannot reach the AI: ${error.message}`)
      throw new ServiceUnavailableException('The helper is not available right now.')
    }
    if (error instanceof Anthropic.APIError) {
      logger.error(`The AI answered ${error.status}: ${error.message}`)
      throw new BadGatewayException('The helper could not answer.')
    }
    throw error
  }
}

/** The text of an answer, without the thinking and other non-text parts. */
export function textOf(response: Anthropic.Message): string {
  return response.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim()
}
