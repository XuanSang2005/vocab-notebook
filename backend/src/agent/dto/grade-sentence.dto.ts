import { Transform } from 'class-transformer'
import {
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  ValidateIf,
  type ValidationArguments,
} from 'class-validator'
import { trimText } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import {
  GRADED_KINDS,
  type GradedKind,
  PRACTICE_LIMITS,
  PRACTICE_MESSAGES,
} from '../practice.rules'

/** What to say when the text a sentence answers (`source`) is missing, by the kind. */
const sourceRequired = ({ object }: ValidationArguments) =>
  (object as GradeSentenceDto).kind === 'answer-question'
    ? PRACTICE_MESSAGES.questionRequired
    : PRACTICE_MESSAGES.sourceRequired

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

  /**
   * What the sentence answers: the Vietnamese sentence that was translated (`translate`), or
   * Penny's question (`answer-question`). Ignored for `write-sentence`.
   */
  @ValidateIf((body: GradeSentenceDto) => body.kind !== 'write-sentence')
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(PRACTICE_LIMITS.sentenceMax, { message: PRACTICE_MESSAGES.sourceTooLong })
  @IsNotEmpty({ message: sourceRequired })
  @IsString({ message: PRACTICE_MESSAGES.sourceNotText })
  @IsDefined({ message: sourceRequired })
  source?: string
}
