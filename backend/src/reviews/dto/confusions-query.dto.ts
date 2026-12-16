import { Transform } from 'class-transformer'
import { IsInt, IsOptional, Max, Min } from 'class-validator'
import { CONFUSION_LIMITS } from '../confusions.rules'
import { REVIEW_MESSAGES } from '../reviews.rules'

/** The query of GET /api/reviews/confusions: `?days=<n>` (1 to 90, 30 when left out). */
export class ConfusionsQueryDto {
  /** A query value is text, hence Number(). */
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value,
  )
  @Max(CONFUSION_LIMITS.daysMax, { message: REVIEW_MESSAGES.daysNotWhole })
  @Min(1, { message: REVIEW_MESSAGES.daysNotWhole })
  @IsInt({ message: REVIEW_MESSAGES.daysNotWhole })
  @IsOptional()
  days?: number
}
