import { type PartOfSpeech, PARTS_OF_SPEECH, WORD_LIMITS } from '@inkling/shared'
import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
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
import { FocusInTerm } from '../word-focus'
import { normalisePartOfSpeech, normaliseTags, WORD_MESSAGES } from '../word.rules'

/**
 * The fields of a new word, without its topic: what each word of an import holds (see
 * ImportWordsDto), and the base of CreateWordDto.
 *
 * How to read a field: @Transform cleans the value up first (trimming etc.). Then the rules
 * below it are checked from the bottom one up, and only the first that fails is reported.
 * UpdateWordDto has the same rules; change both together.
 */
export class WordFieldsDto {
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

  /** How the term is said, in IPA. May be left out, null or empty: all mean "not given". */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.ipaMax, { message: WORD_MESSAGES.ipaTooLong })
  @IsString({ message: WORD_MESSAGES.ipaNotText })
  @IsOptional()
  ipa?: string | null

  /** One of PARTS_OF_SPEECH, any case. May be left out, null or empty: all mean "not given". */
  @Transform(({ value }) => normalisePartOfSpeech(value))
  @IsIn(PARTS_OF_SPEECH, { message: WORD_MESSAGES.partOfSpeechUnknown })
  @IsOptional()
  partOfSpeech?: PartOfSpeech | null

  /** The user's own notes, over several lines if they like. Left out, null or empty: none. */
  @Transform(({ value }) => trimTextOrNull(value))
  @MaxCharacters(WORD_LIMITS.notesMax, { message: WORD_MESSAGES.notesTooLong })
  @IsString({ message: WORD_MESSAGES.notesNotText })
  @IsOptional()
  notes?: string | null

  /**
   * The key words of the term (see shared/src/focus.ts): one to three of its words, side by side.
   * Left out, null or empty: none. Stored as the term writes them (see WordsService).
   */
  @Transform(({ value }) => trimTextOrNull(value))
  @FocusInTerm({ message: WORD_MESSAGES.focusNotInTerm })
  @MaxCharacters(WORD_LIMITS.focusMax, { message: WORD_MESSAGES.focusTooLong })
  @IsString({ message: WORD_MESSAGES.focusNotText })
  @IsOptional()
  focus?: string | null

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

/** The body of POST /api/words: the fields of a word (see WordFieldsDto) and its topic. */
export class CreateWordDto extends WordFieldsDto {
  /**
   * The id of the topic the word goes in. May be left out or null: both mean "no topic".
   * Only the shape is checked here; WordsService checks that the topic exists.
   */
  @IsUUID(undefined, { message: WORD_MESSAGES.topicNotFound })
  @IsOptional()
  topicId?: string | null
}
