import { type PartOfSpeech, PARTS_OF_SPEECH, WORD_LIMITS } from '@inkling/shared'
import { Transform } from 'class-transformer'
import { IsDefined, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator'
import { trimText, trimTextOrNull } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { normalisePartOfSpeech, WORD_MESSAGES } from '../../words/word.rules'

/**
 * The body of POST /api/agent/memory-aid: the term, and what the learner knows about it so far
 * so that Penny keeps to that sense. Every field but the term may be left out, null or empty;
 * the limits and messages are those of saving a word.
 */
export class MemoryAidDto {
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(WORD_LIMITS.termMax, { message: WORD_MESSAGES.termTooLong })
  @IsNotEmpty({ message: WORD_MESSAGES.termEmpty })
  @IsString({ message: WORD_MESSAGES.termNotText })
  @IsDefined({ message: WORD_MESSAGES.termRequired })
  term: string

  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.meaningMax, { message: WORD_MESSAGES.meaningTooLong })
  @IsString({ message: WORD_MESSAGES.meaningNotText })
  @IsOptional()
  meaning?: string | null

  @Transform(({ value }) => normalisePartOfSpeech(value))
  @IsIn(PARTS_OF_SPEECH, { message: WORD_MESSAGES.partOfSpeechUnknown })
  @IsOptional()
  partOfSpeech?: PartOfSpeech | null

  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.exampleMax, { message: WORD_MESSAGES.exampleTooLong })
  @IsString({ message: WORD_MESSAGES.exampleNotText })
  @IsOptional()
  example?: string | null
}
