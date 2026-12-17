import { WORD_LIMITS } from '@inkling/shared'
import { Transform } from 'class-transformer'
import { IsDefined, IsNotEmpty, IsOptional, IsString } from 'class-validator'
import { trimText, trimTextOrNull } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { WORD_MESSAGES } from '../../words/word.rules'

/**
 * The body of POST /api/agent/check-word: the text of a word that is about to be saved.
 * The same limits and messages as saving the word itself (CreateWordDto).
 */
export class CheckWordDto {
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

  /** May be left out, null or empty: all mean "no example". */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.exampleMax, { message: WORD_MESSAGES.exampleTooLong })
  @IsString({ message: WORD_MESSAGES.exampleNotText })
  @IsOptional()
  example?: string | null
}
