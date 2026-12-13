import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { AgentService } from './agent.service'
import { ChatDto } from './dto/chat.dto'
import { CheckWordDto } from './dto/check-word.dto'
import { FillWordDto } from './dto/fill-word.dto'

/** The routes behind Penny, the in-app helper. */
@Controller('agent')
export class AgentController {
  constructor(private readonly agent: AgentService) {}

  /**
   * POST /api/agent/chat: the conversation so far in, Penny's next message out. Penny sees
   * only the signed-in user's own notebook.
   */
  @Post('chat')
  @HttpCode(200)
  async chat(@CurrentUser() user: User, @Body() body: ChatDto) {
    return { reply: await this.agent.reply(user.id, body.messages) }
  }

  /** POST /api/agent/check-word: a word about to be saved in, corrections out (often none). */
  @Post('check-word')
  @HttpCode(200)
  async checkWord(@Body() body: CheckWordDto) {
    return { issues: await this.agent.checkWord(body) }
  }

  /**
   * POST /api/agent/fill-word: a term (and what the learner wrote so far) in; a Vietnamese
   * meaning, an example, the IPA and the part of speech out, for the learner to check.
   */
  @Post('fill-word')
  @HttpCode(200)
  fillWord(@Body() body: FillWordDto) {
    return this.agent.fillWord(body)
  }
}
