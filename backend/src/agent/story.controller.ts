import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { StoryDto } from './dto/story.dto'
import { StoryService } from './story.service'

/**
 * Penny's story route, beside the other agent routes (same /api/agent prefix). A controller of
 * its own so the story stays in its own files.
 */
@Controller('agent')
export class StoryController {
  constructor(private readonly story: StoryService) {}

  /**
   * POST /api/agent/story: 4 to 6 of the user's words in (by id); a passage of about 80 words
   * that uses each once, cut into text and gaps, and up to two comprehension questions out.
   */
  @Post('story')
  @HttpCode(200)
  write(@CurrentUser() user: User, @Body() body: StoryDto) {
    return this.story.write(user.id, body.wordIds)
  }
}
