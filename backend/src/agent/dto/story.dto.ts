import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsUUID,
} from 'class-validator'
import { STORY_LIMITS, STORY_MESSAGES } from '../story.rules'

/**
 * The body of POST /api/agent/story: the words the story reviews, by id. The server loads
 * them itself, from the signed-in user's notebook only.
 *
 * How to read a field: the rules below it are checked from the bottom one up, and only the
 * first that fails is reported.
 */
export class StoryDto {
  @IsUUID('all', { each: true, message: STORY_MESSAGES.wordIdNotUuid })
  @ArrayUnique({ message: STORY_MESSAGES.wordIdsNotUnique })
  @ArrayMaxSize(STORY_LIMITS.wordsMax, { message: STORY_MESSAGES.wordIdsTooMany })
  @ArrayMinSize(STORY_LIMITS.wordsMin, { message: STORY_MESSAGES.wordIdsTooFew })
  @IsArray({ message: STORY_MESSAGES.wordIdsNotList })
  @IsDefined({ message: STORY_MESSAGES.wordIdsRequired })
  wordIds: string[]
}
