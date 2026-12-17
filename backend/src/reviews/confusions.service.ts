import type * as Api from '@inkling/shared'
import { CONFUSION_LIMITS, type WithDates } from '@inkling/shared'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, MoreThanOrEqual, type Repository } from 'typeorm'
import { Word } from '../words/word.entity'
import { type Mixup, rankConfusions } from './confusions.rules'
import type { ConfusionsQueryDto } from './dto/confusions-query.dto'
import { ReviewLog } from './review-log.entity'
import { ReviewClock } from './review-scheduler'

/**
 * One entry of GET /api/reviews/confusions: two words the learner mixes up. The JSON is
 * `ConfusablePair` in @inkling/shared; here the words are entities and the time a `Date`.
 * See `ConfusedPair.wordIds` for the order of the words.
 */
export type ConfusablePair = WithDates<Omit<Api.ConfusablePair, 'words'>, 'lastConfusedAt'> & {
  words: [Word, Word]
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Finds the pairs of the learner's words they mix up, from the wrong answers that picked
 * another of their words. The rule itself (how often, which first) is in confusions.rules.ts.
 */
@Injectable()
export class ConfusionsService {
  constructor(
    @InjectRepository(Word) private readonly words: Repository<Word>,
    @InjectRepository(ReviewLog) private readonly logs: Repository<ReviewLog>,
    private readonly clock: ReviewClock,
  ) {}

  /**
   * The pairs of `userId`'s words mixed up at least twice in the last `days` days (30 when
   * left out), the most mixed up first. Only `userId`'s words: the logs are read for their
   * word ids, and a pick of a word that is not theirs is left out.
   */
  async find(userId: string, query: ConfusionsQueryDto): Promise<ConfusablePair[]> {
    const days = query.days ?? CONFUSION_LIMITS.daysDefault
    const since = new Date(this.clock.now().getTime() - days * DAY_MS)

    const own = new Map((await this.words.find({ where: { userId } })).map((w) => [w.id, w]))
    if (own.size === 0) return []

    const wrong = await this.logs.find({
      select: { wordId: true, chosenWordId: true, reviewedAt: true },
      where: { wordId: In([...own.keys()]), correct: false, reviewedAt: MoreThanOrEqual(since) },
    })
    const mixups = wrong.flatMap((log): Mixup[] =>
      log.chosenWordId && own.has(log.chosenWordId)
        ? [{ wordId: log.wordId, chosenWordId: log.chosenWordId, reviewedAt: log.reviewedAt }]
        : [],
    )

    return rankConfusions(mixups).map(({ wordIds: [first, second], times, lastConfusedAt }) => ({
      words: [own.get(first)!, own.get(second)!],
      times,
      lastConfusedAt,
    }))
  }
}
