import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsNotEmpty,
  IsString,
  IsUUID,
} from 'class-validator'
import { trimText } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { TALK_LIMITS, TALK_MESSAGES } from '../talk.rules'

/**
 * The body of POST /api/agent/talk: the words the questions are about, by id. The server loads
 * them itself, from the signed-in user's notebook only.
 *
 * How to read a field: the rules below it are checked from the bottom one up, and only the
 * first that fails is reported.
 */
export class TalkDto {
  @IsUUID('all', { each: true, message: TALK_MESSAGES.wordIdNotUuid })
  @ArrayUnique({ message: TALK_MESSAGES.wordIdsNotUnique })
  @ArrayMaxSize(TALK_LIMITS.wordsMax, { message: TALK_MESSAGES.wordIdsTooMany })
  @ArrayMinSize(TALK_LIMITS.wordsMin, { message: TALK_MESSAGES.wordIdsTooFew })
  @IsArray({ message: TALK_MESSAGES.wordIdsNotList })
  @IsDefined({ message: TALK_MESSAGES.wordIdsRequired })
  wordIds: string[]
}

/** The body of POST /api/agent/talk/grade: one answer to one question of a talk. */
export class GradeTalkDto {
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(TALK_LIMITS.questionMax, { message: TALK_MESSAGES.questionTooLong })
  @IsNotEmpty({ message: TALK_MESSAGES.questionRequired })
  @IsString({ message: TALK_MESSAGES.questionNotText })
  @IsDefined({ message: TALK_MESSAGES.questionRequired })
  question: string

  /** The words the answer should use, in the order the question gave them. */
  @IsUUID('all', { each: true, message: TALK_MESSAGES.wordIdNotUuid })
  @ArrayUnique({ message: TALK_MESSAGES.wordIdsNotUnique })
  @ArrayMaxSize(TALK_LIMITS.questionWordsMax, { message: TALK_MESSAGES.gradeWordIdsTooMany })
  @ArrayMinSize(1, { message: TALK_MESSAGES.gradeWordIdsTooFew })
  @IsArray({ message: TALK_MESSAGES.wordIdsNotList })
  @IsDefined({ message: TALK_MESSAGES.wordIdsRequired })
  wordIds: string[]

  @Transform(({ value }) => trimText(value))
  @MaxCharacters(TALK_LIMITS.answerMax, { message: TALK_MESSAGES.answerTooLong })
  @IsNotEmpty({ message: TALK_MESSAGES.answerRequired })
  @IsString({ message: TALK_MESSAGES.answerNotText })
  @IsDefined({ message: TALK_MESSAGES.answerRequired })
  answer: string
}
