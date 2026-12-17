import { TOPIC_LIMITS } from '@inkling/shared'
import { Transform } from 'class-transformer'
import { IsOptional, IsString } from 'class-validator'
import { trimTextOrNull } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { TOPIC_MESSAGES } from '../topic.rules'

/**
 * The body of PUT /api/topics/:id/publication: what the library says about the topic.
 *
 * Both fields may be left out or null, and an empty string means the same: "none". Because
 * this is a PUT, a field that is left out is cleared, not kept.
 *
 * How to read a field: @Transform cleans the value up first (trimming). Then the rules below
 * it are checked from the bottom one up, and only the first that fails is reported.
 */
export class PublishTopicDto {
  /** What the topic is about, for someone deciding whether to read it. */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(TOPIC_LIMITS.descriptionMax, { message: TOPIC_MESSAGES.descriptionTooLong })
  @IsString({ message: TOPIC_MESSAGES.descriptionNotText })
  @IsOptional()
  description?: string | null

  /** The name shown as "Shared by …". */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(TOPIC_LIMITS.sharedByMax, { message: TOPIC_MESSAGES.sharedByTooLong })
  @IsString({ message: TOPIC_MESSAGES.sharedByNotText })
  @IsOptional()
  sharedBy?: string | null
}
