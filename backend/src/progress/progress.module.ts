import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { User } from '../auth/user.entity'
import { ReviewCard } from '../reviews/review-card.entity'
import { ReviewLog } from '../reviews/review-log.entity'
import { ReviewClock } from '../reviews/review-scheduler'
import { Topic } from '../topics/topic.entity'
import { Word } from '../words/word.entity'
import { ProgressController } from './progress.controller'
import { ProgressService } from './progress.service'

/**
 * The daily goal, the streak and the statistics page: the routes and the logic. It writes
 * only `users.daily_goal`; everything else it reads from the words, topics and review tables.
 * It shares the reviews module's clock, so "today" is the same moment for both.
 */
@Module({
  imports: [TypeOrmModule.forFeature([User, Word, Topic, ReviewCard, ReviewLog])],
  controllers: [ProgressController],
  providers: [ProgressService, ReviewClock],
})
export class ProgressModule {}
