import Anthropic from '@anthropic-ai/sdk'
import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import type { Repository } from 'typeorm'
import { dayKeyIn } from '../progress/calendar'
import { AI_CLIENT } from './ai-client'
import { AI_DEFAULTS, AI_MESSAGES, type AiFeature } from './ai.rules'
import { AiUsage } from './ai-usage.entity'

/** A request to the AI as the features write it: everything but the model, which is chosen here. */
export type AiRequest = Omit<Anthropic.MessageCreateParamsNonStreaming, 'model'>

/**
 * The one way the app asks Claude. Every feature (chat, proof-reading, stories, grading…)
 * goes through `ask`, which:
 *
 * - uses the model from AI_MODEL in backend/.env, so it is chosen in one place;
 * - answers 429 once the user has made their AI calls for the day (AI_DAILY_CALL_LIMIT);
 * - turns the AI's failures into answers the app can give (503, 502), with the real reason
 *   in the server log only;
 * - records the tokens of every call in `ai_usage` and logs a line about them, so the cost of
 *   each feature and the effect of prompt caching can be seen.
 *
 * The key stays here on the server and never reaches the browser.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name)
  /** The model every call uses. */
  readonly model: string
  /** How many calls a user may make in a day; 0 for no limit. */
  readonly dailyCalls: number

  constructor(
    @Inject(AI_CLIENT) private readonly ai: Anthropic,
    config: ConfigService,
    @InjectRepository(AiUsage) private readonly usage: Repository<AiUsage>,
  ) {
    this.model = config.get<string>('AI_MODEL')?.trim() || AI_DEFAULTS.model
    this.dailyCalls = readLimit(config.get<string>('AI_DAILY_CALL_LIMIT'), this.logger)
  }

  /**
   * Sends `request` for `userId`'s `feature` and returns the answer. Throws HttpException
   * (429) when the user is over the daily limit, without asking the AI; ServiceUnavailable-
   * Exception (503) when the AI cannot be reached or is busy; BadGatewayException (502) when
   * it answered with an error.
   */
  async ask(userId: string, feature: AiFeature, request: AiRequest): Promise<Anthropic.Message> {
    const day = dayKeyIn(undefined)(new Date())
    if (this.dailyCalls > 0 && (await this.usage.countBy({ userId, day })) >= this.dailyCalls) {
      this.logger.warn(`User ${userId} reached the daily limit of ${this.dailyCalls} AI calls.`)
      throw new HttpException(AI_MESSAGES.dailyLimit, HttpStatus.TOO_MANY_REQUESTS)
    }

    const response = await this.send({ ...request, model: this.model })
    await this.record(userId, feature, day, response)
    return response
  }

  /** Runs one call and turns the AI's failures into answers the app can give. */
  private async send(
    request: Anthropic.MessageCreateParamsNonStreaming,
  ): Promise<Anthropic.Message> {
    try {
      return await this.ai.messages.create(request)
    } catch (error) {
      if (error instanceof Anthropic.CredentialsError) {
        // No key in backend/.env and no other credentials on the machine.
        this.logger.error('There is no AI key. Set ANTHROPIC_API_KEY in backend/.env.')
        throw new ServiceUnavailableException(AI_MESSAGES.unavailable)
      }
      if (error instanceof Anthropic.AuthenticationError) {
        this.logger.error('The AI key was rejected. Check ANTHROPIC_API_KEY in backend/.env.')
        throw new ServiceUnavailableException(AI_MESSAGES.unavailable)
      }
      if (error instanceof Anthropic.RateLimitError) {
        // The SDK has already retried; the account's own rate limit is still reached.
        this.logger.warn('The AI is rate limited.')
        throw new ServiceUnavailableException(AI_MESSAGES.busy)
      }
      if (error instanceof Anthropic.APIConnectionError) {
        // Timeouts are connection errors too (APIConnectionTimeoutError).
        this.logger.error(`Cannot reach the AI: ${error.message}`)
        throw new ServiceUnavailableException(AI_MESSAGES.unavailable)
      }
      if (error instanceof Anthropic.APIError) {
        this.logger.error(`The AI answered ${error.status}: ${error.message}`)
        throw new BadGatewayException(AI_MESSAGES.noAnswer)
      }
      throw error
    }
  }

  /**
   * Keeps the tokens of one answer and logs them. A failure to keep them is logged and
   * otherwise ignored: the learner has their answer, and it has been paid for already.
   */
  private async record(
    userId: string,
    feature: AiFeature,
    day: string,
    response: Anthropic.Message,
  ): Promise<void> {
    const row = {
      userId,
      feature,
      model: response.model ?? this.model,
      day,
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
      cacheReadTokens: response.usage?.cache_read_input_tokens ?? 0,
      cacheWriteTokens: response.usage?.cache_creation_input_tokens ?? 0,
    }
    this.logger.log(
      `AI ${feature} for user ${userId} (${row.model}): ${row.inputTokens} in, ` +
        `${row.outputTokens} out, ${row.cacheReadTokens} cache read, ` +
        `${row.cacheWriteTokens} cache write.`,
    )
    try {
      await this.usage.insert(row)
    } catch (error) {
      this.logger.error(`Could not record AI usage: ${(error as Error).message}`)
    }
  }
}

/**
 * A system prompt the API may keep in its prompt cache. The cache is a prefix match, so a
 * later call that starts with the same text reads it at about a tenth of the price for five
 * minutes. Use it only for fixed text above the model's minimum cacheable length (512 tokens
 * for Claude Haiku 5.5, about 2,000 characters of English): a shorter prompt is never cached,
 * and the mark would only mislead.
 */
export function cachedSystem(...parts: string[]): Anthropic.TextBlockParam[] {
  return parts.map((text) => ({ type: 'text', text, cache_control: { type: 'ephemeral' } }))
}

/** The text of an answer, without the thinking and other non-text parts. */
export function textOf(response: Anthropic.Message): string {
  return response.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim()
}

/** AI_DAILY_CALL_LIMIT as a number: the default when it is not set, 0 for no limit. */
function readLimit(value: string | undefined, logger: Logger): number {
  const text = value?.trim() ?? ''
  if (text === '') return AI_DEFAULTS.dailyCalls
  const limit = Number(text)
  if (!Number.isInteger(limit) || limit < 0) {
    logger.warn(
      `AI_DAILY_CALL_LIMIT must be a whole number (0 for no limit); using ${AI_DEFAULTS.dailyCalls}.`,
    )
    return AI_DEFAULTS.dailyCalls
  }
  return limit
}
