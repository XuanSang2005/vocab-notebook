import Anthropic from '@anthropic-ai/sdk'
import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { WordsService } from '../words/words.service'
import { askAi, textOf } from './ai-call'
import { AI_CLIENT } from './ai-client'
import { MODEL } from './agent.service'
import { describeStoryWords, STORY_FORMAT, STORY_INSTRUCTIONS } from './story.prompt'
import { readStory, type Story, STORY_LIMITS, STORY_MESSAGES } from './story.rules'

/** Penny writing a short story that reviews a few of the learner's words (see story.rules.ts). */
@Injectable()
export class StoryService {
  private readonly logger = new Logger(StoryService.name)

  constructor(
    @Inject(AI_CLIENT) private readonly ai: Anthropic,
    private readonly words: WordsService,
  ) {}

  /**
   * A passage of about 80 words that uses each of `wordIds` (words of `userId`) once, cut into
   * text and gaps, with up to two comprehension questions.
   *
   * Throws NotFoundException (404) when one of the words is not the user's, Unprocessable-
   * EntityException (422) when the AI declines, and BadGatewayException (502) when it twice
   * wrote a passage that breaks the rules. One retry, because a model that misses a rule once
   * (a word left out, say) usually gets it right on a second try, and the learner is waiting:
   * a third try would rarely pay for the extra seconds.
   */
  async write(userId: string, wordIds: string[]): Promise<Story> {
    const mine = new Map((await this.words.findAll(userId)).map((word) => [word.id, word]))
    const words = wordIds.map((id) => mine.get(id))
    if (words.some((word) => word === undefined)) {
      throw new NotFoundException(STORY_MESSAGES.wordNotFound)
    }
    const asked = words.filter((word) => word !== undefined)

    for (let attempt = 1; attempt <= STORY_LIMITS.attempts; attempt++) {
      const response = await askAi(this.logger, () =>
        this.ai.messages.create({
          model: MODEL,
          max_tokens: 16000,
          // Medium, not low: at low effort the model fitted every word in but wrote a scene per
          // word, a passage that jumped from work to a grandmother to cooking. Tying four to
          // six words into one story needs a moment of planning; the learner waits a little
          // longer for a passage worth reading. A broken one is still asked for again.
          output_config: { effort: 'medium', format: STORY_FORMAT },
          system: STORY_INSTRUCTIONS,
          messages: [{ role: 'user', content: describeStoryWords(asked) }],
        }),
      )

      if (response.stop_reason === 'refusal') {
        throw new UnprocessableEntityException(STORY_MESSAGES.declined)
      }
      const story = response.stop_reason === 'end_turn' ? readStory(textOf(response), asked) : null
      if (story) return story
      this.logger.warn(
        `The AI wrote an unusable story (attempt ${attempt}, stop: ${response.stop_reason}).`,
      )
    }
    throw new BadGatewayException(STORY_MESSAGES.badStory)
  }
}
