import { Body, Controller, Get, Put, Query } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { ProgressQueryDto } from './dto/progress-query.dto'
import { UpdateGoalDto } from './dto/update-goal.dto'
import { ProgressService } from './progress.service'
import type { Progress, ProgressStats } from './progress.types'

/**
 * The HTTP routes for the daily goal, the streak and the statistics. Queries and bodies are
 * checked against the DTO classes by the ValidationPipe (see validation/validation.options.ts)
 * before these methods run. Every route works on the signed-in user's own words only.
 *
 * Every route takes `?tz=<IANA time zone>` (the browser's), which decides where each day
 * starts; left out, the server's local time zone is used.
 */
@Controller('progress')
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  /** GET /api/progress?tz=<zone>: the goal, words reviewed today, the streaks, the last 7 days. */
  @Get()
  progress(@CurrentUser() user: User, @Query() query: ProgressQueryDto): Promise<Progress> {
    return this.progressService.progress(user.id, query.tz)
  }

  /**
   * PUT /api/progress/goal?tz=<zone> `{ goal }`: sets the daily goal (1 to 200 words) and
   * answers with the progress as GET /api/progress does, counted with the new goal.
   */
  @Put('goal')
  setGoal(
    @CurrentUser() user: User,
    @Query() query: ProgressQueryDto,
    @Body() body: UpdateGoalDto,
  ): Promise<Progress> {
    return this.progressService.setGoal(user.id, body.goal, query.tz)
  }

  /** GET /api/progress/stats?tz=<zone>: everything the statistics page shows. */
  @Get('stats')
  stats(@CurrentUser() user: User, @Query() query: ProgressQueryDto): Promise<ProgressStats> {
    return this.progressService.stats(user.id, query.tz)
  }
}
