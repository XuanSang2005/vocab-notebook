import { REVIEW_LIMITS } from '@inkling/shared'
import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import { trimText } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { REVIEW_MESSAGES } from '../reviews.rules'

/**
 * One quiz answer in the body of POST /api/reviews.
 *
 * How to read a field: the rules below it are checked from the bottom one up, and only the
 * first that fails is reported.
 */
export class QuizAnswerDto {
  @IsUUID('all', { message: REVIEW_MESSAGES.wordIdNotUuid })
  @IsDefined({ message: REVIEW_MESSAGES.wordIdNotUuid })
  wordId: string

  /** The question kind, for example "choose-meaning". Any text: an unknown kind counts as recognition. */
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(REVIEW_LIMITS.kindMax, { message: REVIEW_MESSAGES.kindTooLong })
  @IsNotEmpty({ message: REVIEW_MESSAGES.kindRequired })
  @IsString({ message: REVIEW_MESSAGES.kindRequired })
  @IsDefined({ message: REVIEW_MESSAGES.kindRequired })
  kind: string

  @IsBoolean({ message: REVIEW_MESSAGES.correctNotBoolean })
  @IsDefined({ message: REVIEW_MESSAGES.correctNotBoolean })
  correct: boolean

  /**
   * True when the answer was right but for a small spelling slip: it is then rated at most
   * Hard. May be left out or null (an exact answer), so older clients keep working.
   */
  @IsBoolean({ message: REVIEW_MESSAGES.typoNotBoolean })
  @IsOptional()
  typo?: boolean | null

  /** How long the learner took, in milliseconds. May be left out or null. */
  @Max(REVIEW_LIMITS.msMax, { message: REVIEW_MESSAGES.msNotWhole })
  @Min(0, { message: REVIEW_MESSAGES.msNotWhole })
  @IsInt({ message: REVIEW_MESSAGES.msNotWhole })
  @IsOptional()
  ms?: number | null

  /**
   * When the answer was given, as ISO 8601 text with a time zone. May be left out or null:
   * the server then uses the time it received the request. A time in the future counts as now.
   */
  @IsISO8601({ strict: true }, { message: REVIEW_MESSAGES.answeredAtNotDate })
  @IsString({ message: REVIEW_MESSAGES.answeredAtNotDate })
  @IsOptional()
  answeredAt?: string | null

  /**
   * For a wrong answer to a question whose options are the learner's own words: the id of the
   * word they picked instead. May be left out or null, so older clients keep working. A pick
   * that says nothing about a mix-up (a right answer, the word itself, a word that is not the
   * user's or was deleted) is quietly forgotten rather than refused: it must never cost the
   * answer itself.
   */
  @IsUUID('all', { message: REVIEW_MESSAGES.chosenWordIdNotUuid })
  @IsOptional()
  chosenWordId?: string | null
}

/** The body of POST /api/reviews: the answers of one quiz session, in the order they were given. */
export class RecordAnswersDto {
  @ValidateNested({ each: true, message: REVIEW_MESSAGES.answerNotObject })
  @Type(() => QuizAnswerDto)
  @ArrayMaxSize(REVIEW_LIMITS.answersMax, { message: REVIEW_MESSAGES.answersTooMany })
  @ArrayMinSize(REVIEW_LIMITS.answersMin, { message: REVIEW_MESSAGES.answersEmpty })
  @IsArray({ message: REVIEW_MESSAGES.answersNotList })
  @IsDefined({ message: REVIEW_MESSAGES.answersNotList })
  answers: QuizAnswerDto[]
}
