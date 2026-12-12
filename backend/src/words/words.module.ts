import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Word } from './word.entity'
import { WordsController } from './words.controller'
import { WordsService } from './words.service'

/** Everything for the `words` resource: the routes, the logic and access to the `words` table. */
@Module({
  imports: [TypeOrmModule.forFeature([Word])],
  controllers: [WordsController],
  providers: [WordsService],
})
export class WordsModule {}
