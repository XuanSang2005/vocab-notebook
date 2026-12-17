import type { ImportResult } from '@inkling/shared'
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { CreateWordDto } from './dto/create-word.dto'
import { ImportWordsDto } from './dto/import-words.dto'
import { UpdateWordDto } from './dto/update-word.dto'
import type { Word } from './word.entity'
import { WordsService } from './words.service'

/**
 * The HTTP routes for words. Request bodies are checked against the DTO classes by the
 * ValidationPipe (see validation/validation.options.ts) before these methods run.
 *
 * Only for signed-in people (401 otherwise), and each sees only their own words.
 */
@Controller('words')
export class WordsController {
  constructor(private readonly wordsService: WordsService) {}

  /** GET /api/words: all words, newest first. */
  @Get()
  findAll(@CurrentUser() user: User): Promise<Word[]> {
    return this.wordsService.findAll(user.id)
  }

  /** GET /api/words/:id: one word, or 404. */
  @Get(':id')
  findOne(@CurrentUser() user: User, @Param('id') id: string): Promise<Word> {
    return this.wordsService.findOne(user.id, id)
  }

  /** POST /api/words: creates a word and answers 201 with it. */
  @Post()
  create(@CurrentUser() user: User, @Body() body: CreateWordDto): Promise<Word> {
    return this.wordsService.create(user.id, body)
  }

  /**
   * POST /api/words/import: adds many words to one topic at once, all or none, and answers
   * 201 with how many were added and which were skipped (see WordsService.importWords).
   */
  @Post('import')
  importWords(@CurrentUser() user: User, @Body() body: ImportWordsDto): Promise<ImportResult> {
    return this.wordsService.importWords(user.id, body)
  }

  /** PATCH /api/words/:id: changes the fields that were sent and answers with the word, or 404. */
  @Patch(':id')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: UpdateWordDto,
  ): Promise<Word> {
    return this.wordsService.update(user.id, id, body)
  }

  /** DELETE /api/words/:id: deletes the word and answers 204 with no body, or 404. */
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    return this.wordsService.remove(user.id, id)
  }
}
