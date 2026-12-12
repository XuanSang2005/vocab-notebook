import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Topic } from './topic.entity'
import { TopicsController } from './topics.controller'
import { TopicsService } from './topics.service'

/** Everything for the `topics` resource: the routes, the logic and access to the `topics` table. */
@Module({
  imports: [TypeOrmModule.forFeature([Topic])],
  controllers: [TopicsController],
  providers: [TopicsService],
  // The helper (agent module) reads the topics to know what the user is learning.
  exports: [TopicsService],
})
export class TopicsModule {}
