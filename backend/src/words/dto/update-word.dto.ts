import { type PartOfSpeech, PARTS_OF_SPEECH, WORD_LIMITS } from '@inkling/shared'
import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  ValidateIf,
} from 'class-validator'
import { trimText, trimTextOrNull, wasSent } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { normalisePartOfSpeech, normaliseTags, WORD_MESSAGES } from '../word.rules'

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

  /** Null or an empty string removes the IPA. */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.ipaMax, { message: WORD_MESSAGES.ipaTooLong })
  @IsString({ message: WORD_MESSAGES.ipaNotText })
  @IsOptional()
  ipa?: string | null

  /** One of PARTS_OF_SPEECH, any case. Null or an empty string removes it. */
  @Transform(({ value }) => normalisePartOfSpeech(value))
  @IsIn(PARTS_OF_SPEECH, { message: WORD_MESSAGES.partOfSpeechUnknown })
  @IsOptional()
  partOfSpeech?: PartOfSpeech | null

  /** Null or an empty string removes the notes. */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.notesMax, { message: WORD_MESSAGES.notesTooLong })
  @IsString({ message: WORD_MESSAGES.notesNotText })
  @IsOptional()
  notes?: string | null

  /**
   * Null or an empty string removes the key words. Checked against the term by WordsService,
   * as the term may not be in the request.
   */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.focusMax, { message: WORD_MESSAGES.focusTooLong })
  @IsString({ message: WORD_MESSAGES.focusNotText })
  @IsOptional()
  focus?: string | null

  /** Replaces the whole list of tags. Cleaned up and de-duplicated first, as when creating. */
  @Transform(({ value }) => normaliseTags(value))
  @MaxCharacters(WORD_LIMITS.tagMax, { each: true, message: WORD_MESSAGES.tagTooLong })
  @Matches(WORD_LIMITS.tagPattern, { each: true, message: WORD_MESSAGES.tagBadShape })
  @IsString({ each: true, message: WORD_MESSAGES.tagNotText })
  @ArrayMaxSize(WORD_LIMITS.tagsMax, { message: WORD_MESSAGES.tagsTooMany })
  @IsArray({ message: WORD_MESSAGES.tagsNotList })
  @ValidateIf(wasSent)
  tags?: string[]

  /** Moves the word to this topic. Null takes the word out of its topic. */
  @IsUUID(undefined, { message: WORD_MESSAGES.topicNotFound })
  @IsOptional()
  topicId?: string | null
}
