import { ArrayMaxSize, ArrayMinSize, IsArray, IsDefined, IsUUID } from 'class-validator'
import { FOCUS_LIMITS, FOCUS_MESSAGES } from '../focus.rules'

/**
 * The body of POST /api/agent/word-focus: the words to pick key words for, by id. The server
 * loads them itself, from the signed-in user's notebook only; an id given twice is asked once.
 *
 * How to read a field: the rules below it are checked from the bottom one up, and only the
 * first that fails is reported.
 */
export class WordFocusDto {
  @IsUUID('all', { each: true, message: FOCUS_MESSAGES.wordIdNotUuid })
  @ArrayMaxSize(FOCUS_LIMITS.wordsMax, { message: FOCUS_MESSAGES.wordIdsTooMany })
  @ArrayMinSize(1, { message: FOCUS_MESSAGES.wordIdsEmpty })
  @IsArray({ message: FOCUS_MESSAGES.wordIdsNotList })
  @IsDefined({ message: FOCUS_MESSAGES.wordIdsRequired })
  wordIds: string[]
}
