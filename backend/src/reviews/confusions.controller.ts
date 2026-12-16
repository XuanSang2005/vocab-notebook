import { Controller, Get, Query } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { type ConfusablePair, ConfusionsService } from './confusions.service'
import { ConfusionsQueryDto } from './dto/confusions-query.dto'

/** The pairs of words the learner mixes up. Kept apart from ReviewsController, same prefix. */
@Controller('reviews')
export class ConfusionsController {
  constructor(private readonly confusions: ConfusionsService) {}

  /**
   * GET /api/reviews/confusions?days=<n>: the pairs of the signed-in user's words mixed up at
   * least twice (either way round) in the last `days` days (30 when left out, at most 90), the
   * most mixed up first, at most 10.
   */
  @Get('confusions')
  find(@CurrentUser() user: User, @Query() query: ConfusionsQueryDto): Promise<ConfusablePair[]> {
    return this.confusions.find(user.id, query)
  }
}
