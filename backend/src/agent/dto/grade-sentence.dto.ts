import { Transform } from 'class-transformer'
import { IsDefined, IsIn, IsNotEmpty, IsString, IsUUID, ValidateIf } from 'class-validator'
import { trimText } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import {
  GRADED_KINDS,
  type GradedKind,
  PRACTICE_LIMITS,
  PRACTICE_MESSAGES,
} from '../practice.rules'

/** The body of POST /api/agent/grade-sentence: a sentence the learner wrote with one of their words. */
export class GradeSentenceDto {
  @IsUUID('all', { message: PRACTICE_MESSAGES.wordIdNotUuid })
  wordId: string

  @IsIn(GRADED_KINDS, { message: PRACTICE_MESSAGES.gradedKindUnknown })
  kind: GradedKind

  @Transform(({ value }) => trimText(value))
  @MaxCharacters(PRACTICE_LIMITS.sentenceMax, { message: PRACTICE_MESSAGES.answerTooLong })
  @IsNotEmpty({ message: PRACTICE_MESSAGES.answerRequired })
  @IsString({ message: PRACTICE_MESSAGES.answerNotText })
  @IsDefined({ message: PRACTICE_MESSAGES.answerRequired })
  answer: string

  /** The Vietnamese sentence that was translated. Needed for `translate`, ignored otherwise. */
  @ValidateIf((body: GradeSentenceDto) => body.kind === 'translate')
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(PRACTICE_LIMITS.sentenceMax, { message: PRACTICE_MESSAGES.sourceTooLong })
  @IsNotEmpty({ message: PRACTICE_MESSAGES.sourceRequired })
  @IsString({ message: PRACTICE_MESSAGES.sourceNotText })
  @IsDefined({ message: PRACTICE_MESSAGES.sourceRequired })
  source?: string
}
