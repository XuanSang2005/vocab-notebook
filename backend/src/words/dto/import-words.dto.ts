import { WORD_LIMITS } from '@inkling/shared'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDefined,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator'
import { WORD_MESSAGES } from '../word.rules'
import { WordFieldsDto } from './create-word.dto'

/**
 * The body of POST /api/words/import: many new words that all go in one topic.
 *
 * Each word is checked with the same rules as POST /api/words (WordFieldsDto). A message
 * about one word starts with where it is in the list, for example
 * "words.3.Term must not be empty." (counted from 0).
 */
export class ImportWordsDto {
  /**
   * The topic every word goes in. May be left out or null: both mean "no topic".
   * Only the shape is checked here; WordsService checks that the topic exists.
   */
  @IsUUID(undefined, { message: WORD_MESSAGES.topicNotFound })
  @IsOptional()
  topicId?: string | null

  @ValidateNested({ each: true })
  @Type(() => WordFieldsDto)
  @ArrayMaxSize(WORD_LIMITS.importMax, { message: WORD_MESSAGES.importTooMany })
  @ArrayNotEmpty({ message: WORD_MESSAGES.importEmpty })
  @IsArray({ message: WORD_MESSAGES.importNotList })
  @IsDefined({ message: WORD_MESSAGES.importNotList })
  words: WordFieldsDto[]
}
