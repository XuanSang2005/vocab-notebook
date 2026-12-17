import { TOPIC_COLORS, TOPIC_LIMITS, type TopicColor } from '@inkling/shared'
import { Transform } from 'class-transformer'
import { IsDefined, IsIn, IsNotEmpty, IsString, ValidateIf } from 'class-validator'
import { trimText, wasSent } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { TOPIC_MESSAGES } from '../topic.rules'

/**
 * The body of POST /api/topics.
 *
 * How to read a field: @Transform cleans the value up first (trimming). Then the rules below
 * it are checked from the bottom one up, and only the first that fails is reported.
 * UpdateTopicDto has the same rules; change both together.
 */
export class CreateTopicDto {
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(TOPIC_LIMITS.nameMax, { message: TOPIC_MESSAGES.nameTooLong })
  @IsNotEmpty({ message: TOPIC_MESSAGES.nameEmpty })
  @IsString({ message: TOPIC_MESSAGES.nameNotText })
  @IsDefined({ message: TOPIC_MESSAGES.nameRequired })
  name: string

  /** May be left out: TopicsService then picks the next colour in turn. */
  @IsIn(TOPIC_COLORS, { message: TOPIC_MESSAGES.colorUnknown })
  @ValidateIf(wasSent)
  color?: TopicColor
}
