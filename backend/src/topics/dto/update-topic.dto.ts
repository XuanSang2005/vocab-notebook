import { TOPIC_COLORS, TOPIC_LIMITS, type TopicColor } from '@inkling/shared'
import { Transform } from 'class-transformer'
import { IsIn, IsNotEmpty, IsString, ValidateIf } from 'class-validator'
import { trimText, wasSent } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { TOPIC_MESSAGES } from '../topic.rules'

/**
 * The body of PATCH /api/topics/:id. Every field may be left out; a field that is left out
 * keeps its current value.
 *
 * The rules for a field that is sent are the same as in CreateTopicDto (read the note there);
 * change both together.
 */
export class UpdateTopicDto {
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(TOPIC_LIMITS.nameMax, { message: TOPIC_MESSAGES.nameTooLong })
  @IsNotEmpty({ message: TOPIC_MESSAGES.nameEmpty })
  @IsString({ message: TOPIC_MESSAGES.nameNotText })
  @ValidateIf(wasSent)
  name?: string

  @IsIn(TOPIC_COLORS, { message: TOPIC_MESSAGES.colorUnknown })
  @ValidateIf(wasSent)
  color?: TopicColor
}
