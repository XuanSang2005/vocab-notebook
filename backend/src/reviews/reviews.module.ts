import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Word } from '../words/word.entity'
import { ConfusionsController } from './confusions.controller'
import { ConfusionsService } from './confusions.service'
import { ReviewCard } from './review-card.entity'
import { ReviewLog } from './review-log.entity'
import { ReviewClock, ReviewScheduler } from './review-scheduler'
import { ReviewsController } from './reviews.controller'
import { ReviewsService } from './reviews.service'

/**
 * Everything for spaced repetition (FSRS): the routes, the logic, and access to the
 * `review_cards` and `review_logs` tables. It also reads the `words` table: a card is a word's.
 */
@Module({
  imports: [TypeOrmModule.forFeature([ReviewCard, ReviewLog, Word])],
  controllers: [ReviewsController, ConfusionsController],
  providers: [ReviewsService, ConfusionsService, ReviewScheduler, ReviewClock],
})
export class ReviewsModule {}
