import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { GradeTalkDto, TalkDto } from './dto/talk.dto'
import { TalkService } from './talk.service'

/**
 * The routes of "Talk with Penny", beside the other agent routes (same /api/agent prefix). A
 * controller of its own so the talk stays in its own files.
 */
@Controller('agent')
export class TalkController {
  constructor(private readonly talk: TalkService) {}

  /**
   * POST /api/agent/talk: 4 to 8 of the user's words in (by id); two to four questions out,
   * each naming the two or three words its answer should use, with a sample answer.
   */
  @Post('talk')
  @HttpCode(200)
  write(@CurrentUser() user: User, @Body() body: TalkDto) {
    return this.talk.write(user.id, body.wordIds)
  }

  /**
   * POST /api/agent/talk/grade: a question, its words and the learner's answer in; a verdict
   * and a note per word, a note on the whole answer and a better version out.
   */
  @Post('talk/grade')
  @HttpCode(200)
  grade(@CurrentUser() user: User, @Body() body: GradeTalkDto) {
    return this.talk.grade(user.id, body)
  }
}
