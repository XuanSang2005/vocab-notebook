import Anthropic from '@anthropic-ai/sdk'
import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import type { Word } from '../words/word.entity'
import { WordsService } from '../words/words.service'
import { askAi, textOf } from './ai-call'
import { AI_CLIENT } from './ai-client'
import { MODEL } from './agent.service'
import type { GradeTalkDto } from './dto/talk.dto'
import {
  describeTalkAnswer,
  describeTalkWords,
  TALK_FORMAT,
  TALK_GRADE_FORMAT,
  TALK_GRADE_INSTRUCTIONS,
  TALK_INSTRUCTIONS,
} from './talk.prompt'
import {
  readTalk,
  readTalkGrade,
  type Talk,
  type TalkGrade,
  TALK_LIMITS,
  TALK_MESSAGES,
} from './talk.rules'

/** "Talk with Penny": her questions about a few due words, and her grading of the answers. */
@Injectable()
export class TalkService {
  private readonly logger = new Logger(TalkService.name)

  constructor(
    @Inject(AI_CLIENT) private readonly ai: Anthropic,
    private readonly words: WordsService,
  ) {}

  /**
   * Two to four questions about `wordIds` (words of `userId`), each to be answered with two or
   * three of them, every word in exactly one question.
   *
   * Throws NotFoundException (404) when one of the words is not the user's, Unprocessable-
   * EntityException (422) when the AI declines, and BadGatewayException (502) when it twice
   * wrote questions that break the rules. One retry, as for a story: a model that misses a
   * rule once (a word left out, say) usually gets it right the second time.
   */
  async write(userId: string, wordIds: string[]): Promise<Talk> {
    const asked = await this.load(userId, wordIds)

    for (let attempt = 1; attempt <= TALK_LIMITS.attempts; attempt++) {
      const response = await askAi(this.logger, () =>
        this.ai.messages.create({
          model: MODEL,
          max_tokens: 16000,
          // Grouping the words into questions that fit one conversation, without writing any of
          // them out, takes a moment of planning; the learner is shown a waiting state.
          output_config: { effort: 'medium', format: TALK_FORMAT },
          system: TALK_INSTRUCTIONS,
          messages: [{ role: 'user', content: describeTalkWords(asked) }],
        }),
      )

      if (response.stop_reason === 'refusal') {
        throw new UnprocessableEntityException(TALK_MESSAGES.declined)
      }
      const talk = response.stop_reason === 'end_turn' ? readTalk(textOf(response), asked) : null
      if (talk) return talk
      this.logger.warn(
        `The AI wrote unusable talk questions (attempt ${attempt}, stop: ${response.stop_reason}).`,
      )
    }
    throw new BadGatewayException(TALK_MESSAGES.badTalk)
  }

  /**
   * How each of the words was used in the learner's answer to `question`. Throws
   * NotFoundException (404) for a word they do not have, UnprocessableEntityException (422)
   * when the AI declines and BadGatewayException (502) when its answer cannot be used (the
   * learner can try again or judge the answer themselves).
   */
  async grade(userId: string, { question, wordIds, answer }: GradeTalkDto): Promise<TalkGrade> {
    const words = await this.load(userId, wordIds)

    const response = await askAi(this.logger, () =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // The learner waits for this one: keep it quick, like grading a single sentence.
        output_config: { effort: 'low', format: TALK_GRADE_FORMAT },
        system: TALK_GRADE_INSTRUCTIONS,
        messages: [{ role: 'user', content: describeTalkAnswer(question, words, answer) }],
      }),
    )

    if (response.stop_reason === 'refusal') {
      throw new UnprocessableEntityException(TALK_MESSAGES.gradeDeclined)
    }
    const grade =
      response.stop_reason === 'end_turn' ? readTalkGrade(textOf(response), words, answer) : null
    if (grade === null) {
      this.logger.warn(`The AI gave an unusable talk grade (stop: ${response.stop_reason}).`)
      throw new BadGatewayException(TALK_MESSAGES.badGrade)
    }
    return grade
  }

  /** `userId`'s words with these ids, in the same order. 404 when one is not theirs. */
  private async load(userId: string, wordIds: readonly string[]): Promise<Word[]> {
    const mine = new Map((await this.words.findAll(userId)).map((word) => [word.id, word]))
    const words = wordIds.map((id) => mine.get(id))
    if (words.some((word) => word === undefined)) {
      throw new NotFoundException(TALK_MESSAGES.wordNotFound)
    }
    return words as Word[]
  }
}
