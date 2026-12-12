import { Transform } from 'class-transformer'
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator'
import { REVIEW_LIMITS, REVIEW_MESSAGES } from '../reviews.rules'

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
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value,
  )
  @Max(REVIEW_LIMITS.dueMax, { message: REVIEW_MESSAGES.limitNotWhole })
  @Min(1, { message: REVIEW_MESSAGES.limitNotWhole })
  @IsInt({ message: REVIEW_MESSAGES.limitNotWhole })
  @IsOptional()
  limit?: number
}
