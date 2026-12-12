import { IsInt, Max, Min } from 'class-validator'
import { PROGRESS_LIMITS, PROGRESS_MESSAGES } from '../progress.rules'

/**
 * The body of PUT /api/progress/goal: `{ goal }`, a whole number from 1 to 200.
 *
 * How to read a field: the rules below it are checked from the bottom one up, and only the
 * first that fails is reported.
 */
export class UpdateGoalDto {
  @Max(PROGRESS_LIMITS.goalMax, { message: PROGRESS_MESSAGES.goalNotWhole })
  @Min(PROGRESS_LIMITS.goalMin, { message: PROGRESS_MESSAGES.goalNotWhole })
  @IsInt({ message: PROGRESS_MESSAGES.goalNotWhole })
  goal: number
}
