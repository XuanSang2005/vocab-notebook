import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { ReviewCard } from '../reviews/review-card.entity'
import { ReviewLog } from '../reviews/review-log.entity'
import { ReviewClock } from '../reviews/review-scheduler'
import { Word } from '../words/word.entity'
import { PushSender } from './push-sender'
import { PushSubscription } from './push-subscription.entity'
import { ReminderScheduler } from './reminder-scheduler'
import { RemindersController } from './reminders.controller'
import { RemindersService } from './reminders.service'

/**
 * Review reminders (Web Push): the routes that turn them on and off, the `push_subscriptions`
 * table, and the job that sends them when words are due. It reads the words and review tables
 * to count what is due, and shares the reviews module's clock, so "due now" means the same.
 */
@Module({
  imports: [TypeOrmModule.forFeature([PushSubscription, Word, ReviewCard, ReviewLog])],
  controllers: [RemindersController],
  providers: [RemindersService, PushSender, ReminderScheduler, ReviewClock],
})
export class RemindersModule {}
