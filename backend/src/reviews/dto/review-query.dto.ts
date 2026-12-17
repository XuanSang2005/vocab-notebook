import { REVIEW_LIMITS } from '@inkling/shared'
import { Transform } from 'class-transformer'
import { IsInt, IsOptional, IsUUID, Max, Min, ValidateIf } from 'class-validator'
import { REVIEW_MESSAGES } from '../reviews.rules'
import { UNSORTED } from '../mastery'

/**
 * The query of GET /api/reviews/summary: `?topic=<id>` counts only that topic's words.
 * Left out, every word counts. A topic id that no topic has simply matches no words.
 */
export class ReviewQueryDto {
  @IsUUID('all', { message: REVIEW_MESSAGES.topicNotUuid })
  @IsOptional()
  topic?: string
}

/** The query of GET /api/reviews/due: `?topic=<id>&limit=<n>`. Both may be left out. */
export class DueQueryDto extends ReviewQueryDto {
  /** How many words at most: 1 to 100, 20 when left out. A query value is text, hence Number(). */
  @Transform(toNumber)
  @Max(REVIEW_LIMITS.dueMax, { message: REVIEW_MESSAGES.limitNotWhole })
  @Min(1, { message: REVIEW_MESSAGES.limitNotWhole })
  @IsInt({ message: REVIEW_MESSAGES.limitNotWhole })
  @IsOptional()
  limit?: number
}

/** A query value as a number, when it is one: query values arrive as text. */
function toNumber({ value }: { value: unknown }): unknown {
  return typeof value === 'string' && value.trim() !== '' ? Number(value) : value
}

/**
 * The query of GET /api/reviews/mastery: `?topic=<id>` gives only that topic's words, and
 * `?topic=unsorted` only the words without a topic. Left out, every word is given.
 */
export class MasteryQueryDto {
  @IsUUID('all', { message: REVIEW_MESSAGES.topicNotUuidOrUnsorted })
  // "unsorted" is not an id, so the id check is skipped for it.
  @ValidateIf((query: MasteryQueryDto) => query.topic !== UNSORTED)
  @IsOptional()
  topic?: string
}

/**
 * The query of GET /api/reviews/missed: `?days=<n>` (1 to 90, 7 when left out) and `?topic=`
 * as for the mastery route (a topic's id, or `unsorted`).
 */
export class MissedQueryDto extends MasteryQueryDto {
  @Transform(toNumber)
  @Max(REVIEW_LIMITS.missedDaysMax, { message: REVIEW_MESSAGES.daysNotWhole })
  @Min(1, { message: REVIEW_MESSAGES.daysNotWhole })
  @IsInt({ message: REVIEW_MESSAGES.daysNotWhole })
  @IsOptional()
  days?: number
}
