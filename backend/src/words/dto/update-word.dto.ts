import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import {
  normaliseTags,
  trimText,
  trimTextOrNull,
  wasSent,
  WORD_LIMITS,
  WORD_MESSAGES,
} from '../word.rules'

/**
 * The body of PATCH /api/words/:id. Every field may be left out; a field that is left out
 * keeps its current value.
 *
 * The rules for a field that is sent are the same as in CreateWordDto (read the note there);
 * change both together.
 */
export class UpdateWordDto {
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(WORD_LIMITS.termMax, { message: WORD_MESSAGES.termTooLong })
  @IsNotEmpty({ message: WORD_MESSAGES.termEmpty })
  @IsString({ message: WORD_MESSAGES.termNotText })
  @ValidateIf(wasSent)
  term?: string

  @Transform(({ value }) => trimText(value))
  @MaxCharacters(WORD_LIMITS.meaningMax, { message: WORD_MESSAGES.meaningTooLong })
  @IsNotEmpty({ message: WORD_MESSAGES.meaningEmpty })
  @IsString({ message: WORD_MESSAGES.meaningNotText })
  @ValidateIf(wasSent)
  meaning?: string

  /** Null or an empty string removes the example. */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.exampleMax, { message: WORD_MESSAGES.exampleTooLong })
  @IsString({ message: WORD_MESSAGES.exampleNotText })
  @IsOptional()
  example?: string | null

  /** Replaces the whole list of tags. Cleaned up and de-duplicated first, as when creating. */
  @Transform(({ value }) => normaliseTags(value))
  @MaxCharacters(WORD_LIMITS.tagMax, { each: true, message: WORD_MESSAGES.tagTooLong })
  @Matches(WORD_LIMITS.tagPattern, { each: true, message: WORD_MESSAGES.tagBadShape })
  @IsString({ each: true, message: WORD_MESSAGES.tagNotText })
  @ArrayMaxSize(WORD_LIMITS.tagsMax, { message: WORD_MESSAGES.tagsTooMany })
  @IsArray({ message: WORD_MESSAGES.tagsNotList })
  @ValidateIf(wasSent)
  tags?: string[]
}
