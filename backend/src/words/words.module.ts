import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Topic } from '../topics/topic.entity'
import { Word } from './word.entity'
import { WordsController } from './words.controller'
import { WordsService } from './words.service'

/**
 * Everything for the `words` resource: the routes, the logic and access to the `words` table.
 * It also reads the `topics` table, to check that the topic a word is put in exists.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Word, Topic])],
  controllers: [WordsController],
  providers: [WordsService],
  // The helper (agent module) reads the words to know what the user is learning.
  exports: [WordsService],
})
export class WordsModule {}
