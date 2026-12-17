import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { WordFocusDto } from './dto/word-focus.dto'
import { FocusService } from './focus.service'

/** Penny picking the key words of the learner's phrases. Kept apart from AgentController. */
@Controller('agent')
export class FocusController {
  constructor(private readonly focusService: FocusService) {}

  /**
   * POST /api/agent/word-focus: the ids of some of the signed-in user's words in; the key words
   * Penny picked and saved for those that are phrases without any, out. The app asks this for
   * the words about to be reviewed, so their gaps ask only for the key words.
   */
  @Post('word-focus')
  @HttpCode(200)
  async fill(@CurrentUser() user: User, @Body() body: WordFocusDto) {
    return { words: await this.focusService.fill(user.id, body.wordIds) }
  }
}
