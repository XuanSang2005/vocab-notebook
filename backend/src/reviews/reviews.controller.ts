import { Body, Controller, Get, Post, Query } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import {
  DueQueryDto,
  MasteryQueryDto,
  MissedQueryDto,
  ReviewQueryDto,
} from './dto/review-query.dto'
import { RecordAnswersDto } from './dto/record-answers.dto'
import { ReviewsService } from './reviews.service'
import type { DueItem, MasteryMap, MissedWord, ReviewResult, ReviewSummary } from './reviews.types'

/**
 * The HTTP routes for spaced repetition. Queries and bodies are checked against the DTO
 * classes by the ValidationPipe (see validation/validation.options.ts) before these methods run.
 * Every route works on the signed-in user's own words only.
 */
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  /**
   * GET /api/reviews/due?topic=<id>&limit=<n>: the words to study now, due ones first (most
   * overdue first), then new ones (oldest first). `limit` is 1 to 100, 20 when left out.
   */
  @Get('due')
  findDue(@CurrentUser() user: User, @Query() query: DueQueryDto): Promise<DueItem[]> {
    return this.reviewsService.findDue(user.id, query)
  }

  /** GET /api/reviews/summary?topic=<id>: due now, due today, new, reviewed today, next due. */
  @Get('summary')
  summary(@CurrentUser() user: User, @Query() query: ReviewQueryDto): Promise<ReviewSummary> {
    return this.reviewsService.summary(user.id, query)
  }

  /**
   * GET /api/reviews/mastery?topic=<id|unsorted>: how well each word is known (new, learning,
   * familiar, mastered), with its due time and lapses, keyed by the word's id.
   */
  @Get('mastery')
  mastery(@CurrentUser() user: User, @Query() query: MasteryQueryDto): Promise<MasteryMap> {
    return this.reviewsService.mastery(user.id, query)
  }

  /**
   * GET /api/reviews/missed?days=<n>&topic=<id|unsorted>: the words answered wrongly in the
   * last `days` days (7 when left out, at most 90), the most missed first, each with how many
   * times and when last.
   */
  @Get('missed')
  missed(@CurrentUser() user: User, @Query() query: MissedQueryDto): Promise<MissedWord[]> {
    return this.reviewsService.missed(user.id, query)
  }

  /**
   * POST /api/reviews: saves a quiz session's answers and answers 201 with each word's new
   * due time and state. 404 when a word id is unknown or another user's (then nothing is saved).
   */
  @Post()
  record(@CurrentUser() user: User, @Body() body: RecordAnswersDto): Promise<ReviewResult[]> {
    return this.reviewsService.record(user.id, body)
  }
}
