import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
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
 * The body of POST /api/words.
 *
 * How to read a field: @Transform cleans the value up first (trimming etc.). Then the rules
 * below it are checked from the bottom one up, and only the first that fails is reported.
 * UpdateWordDto has the same rules; change both together.
 */
export class CreateWordDto {
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(WORD_LIMITS.termMax, { message: WORD_MESSAGES.termTooLong })
  @IsNotEmpty({ message: WORD_MESSAGES.termEmpty })
  @IsString({ message: WORD_MESSAGES.termNotText })
  @IsDefined({ message: WORD_MESSAGES.termRequired })
  term: string

  @Transform(({ value }) => trimText(value))
  @MaxCharacters(WORD_LIMITS.meaningMax, { message: WORD_MESSAGES.meaningTooLong })
  @IsNotEmpty({ message: WORD_MESSAGES.meaningEmpty })
  @IsString({ message: WORD_MESSAGES.meaningNotText })
  @IsDefined({ message: WORD_MESSAGES.meaningRequired })
  meaning: string

  /** May be left out or null: both mean "no example". So does an empty string. */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.exampleMax, { message: WORD_MESSAGES.exampleTooLong })
  @IsString({ message: WORD_MESSAGES.exampleNotText })
  @IsOptional()
  example?: string | null

  /**
   * May be left out, which means "no tags". The tags are cleaned up and de-duplicated first,
   * so the limit of 8 counts different tags.
   */
  @Transform(({ value }) => normaliseTags(value))
  @MaxCharacters(WORD_LIMITS.tagMax, { each: true, message: WORD_MESSAGES.tagTooLong })
  @Matches(WORD_LIMITS.tagPattern, { each: true, message: WORD_MESSAGES.tagBadShape })
  @IsString({ each: true, message: WORD_MESSAGES.tagNotText })
  @ArrayMaxSize(WORD_LIMITS.tagsMax, { message: WORD_MESSAGES.tagsTooMany })
  @IsArray({ message: WORD_MESSAGES.tagsNotList })
  @ValidateIf(wasSent)
  tags?: string[]
}
