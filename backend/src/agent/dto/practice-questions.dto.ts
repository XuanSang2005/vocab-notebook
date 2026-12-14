import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsIn,
  IsUUID,
  ValidateNested,
} from 'class-validator'
import {
  PRACTICE_LIMITS,
  PRACTICE_MESSAGES,
  WRITTEN_KINDS,
  type WrittenKind,
} from '../practice.rules'

/** One question to write: about which word, and of which kind. */
export class PracticeItemDto {
  @IsUUID('all', { message: PRACTICE_MESSAGES.wordIdNotUuid })
  wordId: string

  @IsIn(WRITTEN_KINDS, { message: PRACTICE_MESSAGES.writtenKindUnknown })
  kind: WrittenKind
}

/** The body of POST /api/agent/practice-questions: the questions to write, a few at a time. */
export class PracticeQuestionsDto {
  @ValidateNested({ each: true })
  @Type(() => PracticeItemDto)
  @ArrayMaxSize(PRACTICE_LIMITS.itemsMax, { message: PRACTICE_MESSAGES.itemsTooMany })
  @ArrayMinSize(1, { message: PRACTICE_MESSAGES.itemsEmpty })
  @IsArray({ message: PRACTICE_MESSAGES.itemsNotList })
  @IsDefined({ message: PRACTICE_MESSAGES.itemsRequired })
  items: PracticeItemDto[]
}
