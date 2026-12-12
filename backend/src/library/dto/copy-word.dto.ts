import { IsOptional, IsUUID } from 'class-validator'
import { WORD_MESSAGES } from '../../words/word.rules'

/** The body of POST /api/library/:id/words/:wordId/copy: where the copy goes. */
export class CopyWordDto {
  /**
   * The id of one of the reader's topics. May be left out or null: both mean "no topic"
   * (the word is unsorted). Only the shape is checked here; LibraryCopyService checks that
   * the topic is the reader's.
   */
  @IsUUID(undefined, { message: WORD_MESSAGES.topicNotFound })
  @IsOptional()
  topicId?: string | null
}
