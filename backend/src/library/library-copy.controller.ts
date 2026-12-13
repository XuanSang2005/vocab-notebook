import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import type { Word } from '../words/word.entity'
import { CopyWordDto } from './dto/copy-word.dto'
import { LibraryCopyService } from './library-copy.service'
import type { LibraryCopyReport } from './library.types'

/**
 * The library's routes that write: they copy a shared topic, or one of its words, into the
 * reader's own notebook.
 *
 * A controller of its own, without @Public(), so these routes need a signed-in reader (401
 * otherwise) while the rest of the library (LibraryController) stays open to everyone.
 */
@Controller('library')
export class LibraryCopyController {
  constructor(private readonly libraryCopyService: LibraryCopyService) {}

  /**
   * POST /api/library/:id/copy: copies the shared topic and the words the reader does not have
   * yet into a new topic of theirs, and answers 200 with what was done (see
   * LibraryCopyReport): 200 rather than 201, because when the reader already has every word
   * nothing is made. 404 when the topic is not in the library.
   */
  @Post(':id/copy')
  @HttpCode(200)
  copyTopic(@CurrentUser() user: User, @Param('id') id: string): Promise<LibraryCopyReport> {
    return this.libraryCopyService.copyTopic(user.id, id)
  }

  /**
   * POST /api/library/:id/words/:wordId/copy: copies one word of the shared topic into the
   * reader's topic `topicId` (null or left out: no topic), and answers 201 with the new word.
   * 404 for a topic not in the library or a word not in it, 400 for a topic that is not the
   * reader's, 409 when the reader already has the term.
   */
  @Post(':id/words/:wordId/copy')
  copyWord(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Param('wordId') wordId: string,
    @Body() body: CopyWordDto,
  ): Promise<Word> {
    return this.libraryCopyService.copyWord(user.id, id, wordId, body.topicId ?? null)
  }
}
