import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Topic } from '../topics/topic.entity'
import { Word } from '../words/word.entity'
import { LibraryCopyController } from './library-copy.controller'
import { LibraryCopyService } from './library-copy.service'
import { LibraryController } from './library.controller'
import { LibraryService } from './library.service'

/**
 * The library: the routes that let anyone read the topics that were shared, and those that
 * let a signed-in reader copy them into their own notebook. It has no table of its own; it
 * reads (and, to copy, writes) the `topics` and `words` tables.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Topic, Word])],
  controllers: [LibraryController, LibraryCopyController],
  providers: [LibraryService, LibraryCopyService],
})
export class LibraryModule {}
