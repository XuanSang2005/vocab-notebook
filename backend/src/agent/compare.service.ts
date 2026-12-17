import type Anthropic from '@anthropic-ai/sdk'
import type { ComparisonExample } from '@inkling/shared'
import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { Repository } from 'typeorm'
import type { Word } from '../words/word.entity'
import { WordsService } from '../words/words.service'
import { askAi, textOf } from './ai-call'
import { AI_CLIENT } from './ai-client'
import { COMPARE_FORMAT, COMPARE_INSTRUCTIONS, describePair } from './compare.prompt'
import {
  COMPARE_MESSAGES,
  comparisonSource,
  readComparison,
  storedOrder,
  type WordComparisonCard,
} from './compare.rules'
import { WordComparison } from './word-comparison.entity'

/** The same model as the rest of Penny (see agent.service.ts). */
const MODEL = 'claude-haiku-5-5'

/**
 * Penny's comparison cards for two words the learner mixes up. A card is written once per
 * user and pair and kept in `word_comparisons`; it is written again only when either word's
 * term or meaning has changed since, because that is all the card is about. Keeping it in the
 * database (not in memory) means it survives restarts and costs one AI call per pair, ever,
 * however often the learner opens it or practises with it.
 */
@Injectable()
export class CompareService {
  private readonly logger = new Logger(CompareService.name)

  constructor(
    @Inject(AI_CLIENT) private readonly ai: Anthropic,
    private readonly words: WordsService,
    @InjectRepository(WordComparison) private readonly cards: Repository<WordComparison>,
  ) {}

  /**
   * The card for two of `userId`'s words, in the order asked. Throws BadRequestException (400)
   * for the same word twice, NotFoundException (404) for a word they do not have,
   * UnprocessableEntityException (422) when the AI declines and BadGatewayException (502)
   * when its answer cannot be used (then nothing is kept, and the next view tries again).
   */
  async compare(userId: string, [askedA, askedB]: [string, string]): Promise<WordComparisonCard> {
    if (askedA === askedB) throw new BadRequestException(COMPARE_MESSAGES.sameWord)
    const [a, b] = await Promise.all([
      this.words.findOne(userId, askedA),
      this.words.findOne(userId, askedB),
    ])
    const [first, second] = storedOrder(a, b)
    const source = comparisonSource(first, second)

    const kept = await this.cards.findOneBy({
      userId,
      firstWordId: first.id,
      secondWordId: second.id,
    })
    const card = kept?.source === source ? kept : await this.write(userId, first, second, source)
    return inAskedOrder(card, askedA)
  }

  /** Asks the AI for the card about `first` and `second` (stored order) and keeps it. */
  private async write(
    userId: string,
    first: Word,
    second: Word,
    source: string,
  ): Promise<WordComparison> {
    const response = await askAi(this.logger, () =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // Sentences that only one of two close words fits take some care; it is written once.
        output_config: { effort: 'medium', format: COMPARE_FORMAT },
        system: COMPARE_INSTRUCTIONS,
        messages: [{ role: 'user', content: describePair(first, second) }],
      }),
    )

    if (response.stop_reason === 'refusal') {
      throw new UnprocessableEntityException(COMPARE_MESSAGES.declined)
    }
    const read =
      response.stop_reason === 'end_turn' ? readComparison(textOf(response), first, second) : null
    if (read === null) {
      this.logger.warn(`The AI gave an unusable comparison (stop: ${response.stop_reason}).`)
      throw new BadGatewayException(COMPARE_MESSAGES.badAnswer)
    }

    const fields = {
      userId,
      firstWordId: first.id,
      secondWordId: second.id,
      source,
      explanation: read.explanation,
      firstExample: read.first.sentence,
      firstAnswer: read.first.answer,
      secondExample: read.second.sentence,
      secondAnswer: read.second.answer,
    }
    // One row per user and pair: a card written again replaces the old one, and two views
    // at the same moment cannot make two rows.
    await this.cards.upsert(fields, ['userId', 'firstWordId', 'secondWordId'])
    return Object.assign(new WordComparison(), fields)
  }
}

/** The kept card as the route sends it, with `askedFirst` first. */
function inAskedOrder(card: WordComparison, askedFirst: string): WordComparisonCard {
  const first: ComparisonExample = {
    wordId: card.firstWordId,
    sentence: card.firstExample,
    answer: card.firstAnswer,
  }
  const second: ComparisonExample = {
    wordId: card.secondWordId,
    sentence: card.secondExample,
    answer: card.secondAnswer,
  }
  const examples: [ComparisonExample, ComparisonExample] =
    askedFirst === card.firstWordId ? [first, second] : [second, first]
  return {
    wordIds: [examples[0].wordId, examples[1].wordId],
    explanation: card.explanation,
    examples,
  }
}
