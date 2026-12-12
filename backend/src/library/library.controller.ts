import { Controller, Get, Param } from '@nestjs/common'
import { Public } from '../auth/session.decorators'
import { LibraryService } from './library.service'
import type { LibraryListing, LibraryTopicWithWords } from './library.types'

/**
 * The HTTP routes of the library: the shared topics, for anyone to read. There is nothing to
 * write here; a topic is shared with PUT /api/topics/:id/publication.
 *
 * Open to people who are not signed in (@Public), and it shows the shared topics of every user.
 */
@Public()
@Controller('library')
export class LibraryController {
  constructor(private readonly libraryService: LibraryService) {}

  /** GET /api/library: every shared topic, the most recently shared first. */
  @Get()
  findAll(): Promise<LibraryListing[]> {
    return this.libraryService.findAll()
  }

  /** GET /api/library/:id: one shared topic with its words, or 404 (also for a private topic). */
  @Get(':id')
  findOne(@Param('id') id: string): Promise<LibraryTopicWithWords> {
    return this.libraryService.findOne(id)
  }
}
