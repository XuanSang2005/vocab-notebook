import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Topic } from '../topics/topic.entity'
import { Word } from '../words/word.entity'
import { LibraryController } from './library.controller'
import { LibraryService } from './library.service'

/**
 * The library: the routes that let anyone read the topics that were shared. It has no table
 * of its own; it reads the `topics` and `words` tables.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Topic, Word])],
  controllers: [LibraryController],
  providers: [LibraryService],
})
export class LibraryModule {}
