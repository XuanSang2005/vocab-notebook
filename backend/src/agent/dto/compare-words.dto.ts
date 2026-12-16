import { ArrayMaxSize, ArrayMinSize, IsArray, IsDefined, IsUUID } from 'class-validator'
import { COMPARE_MESSAGES } from '../compare.rules'

/** The body of POST /api/agent/compare-words: the two words to compare, in either order. */
export class CompareWordsDto {
  @IsUUID('all', { each: true, message: COMPARE_MESSAGES.wordIdsNotPair })
  @ArrayMaxSize(2, { message: COMPARE_MESSAGES.wordIdsNotPair })
  @ArrayMinSize(2, { message: COMPARE_MESSAGES.wordIdsNotPair })
  @IsArray({ message: COMPARE_MESSAGES.wordIdsNotPair })
  @IsDefined({ message: COMPARE_MESSAGES.wordIdsNotPair })
  wordIds: [string, string]
}
