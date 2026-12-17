import { type PartOfSpeech, PARTS_OF_SPEECH, WORD_LIMITS } from '@inkling/shared'
import { Transform, Type } from 'class-transformer'
import {
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator'
import { trimText, trimTextOrNull } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { normalisePartOfSpeech, WORD_MESSAGES } from '../../words/word.rules'
import { FILL_MESSAGES } from '../agent.rules'

/**
 * What the learner has already written for the word, if anything. Penny keeps to the sense it
 * shows. Every field may be left out, null or empty; the limits are those of saving a word.
 */
export class FillWordContextDto {
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.meaningMax, { message: WORD_MESSAGES.meaningTooLong })
  @IsString({ message: WORD_MESSAGES.meaningNotText })
  @IsOptional()
  meaning?: string | null

  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.exampleMax, { message: WORD_MESSAGES.exampleTooLong })
  @IsString({ message: WORD_MESSAGES.exampleNotText })
  @IsOptional()
  example?: string | null

  @Transform(({ value }) => normalisePartOfSpeech(value))
  @IsIn(PARTS_OF_SPEECH, { message: WORD_MESSAGES.partOfSpeechUnknown })
  @IsOptional()
  partOfSpeech?: PartOfSpeech | null
}

/**
 * The body of POST /api/agent/fill-word: the term to fill in, and optionally what the learner
 * has written so far. The term has the same limits and messages as saving a word.
 */
export class FillWordDto {
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(WORD_LIMITS.termMax, { message: WORD_MESSAGES.termTooLong })
  @IsNotEmpty({ message: WORD_MESSAGES.termEmpty })
  @IsString({ message: WORD_MESSAGES.termNotText })
  @IsDefined({ message: WORD_MESSAGES.termRequired })
  term: string

  @ValidateNested()
  @Type(() => FillWordContextDto)
  @IsObject({ message: FILL_MESSAGES.contextNotObject })
  @IsOptional()
  context?: FillWordContextDto | null
}
