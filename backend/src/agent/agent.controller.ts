import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { AgentService } from './agent.service'
import { ChatDto } from './dto/chat.dto'
import { CheckWordDto } from './dto/check-word.dto'
import { FillWordDto } from './dto/fill-word.dto'
import { GradeSentenceDto } from './dto/grade-sentence.dto'
import { MemoryAidDto } from './dto/memory-aid.dto'
import { PracticeQuestionsDto } from './dto/practice-questions.dto'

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
  async checkWord(@CurrentUser() user: User, @Body() body: CheckWordDto) {
    return { issues: await this.agent.checkWord(user.id, body) }
  }

  /**
   * POST /api/agent/fill-word: a term (and what the learner wrote so far) in; a Vietnamese
   * meaning, an example, the IPA and the part of speech out, for the learner to check.
   */
  @Post('fill-word')
  @HttpCode(200)
  fillWord(@CurrentUser() user: User, @Body() body: FillWordDto) {
    return this.agent.fillWord(user.id, body)
  }

  /**
   * POST /api/agent/memory-aid: a term (and what the learner knows about it) in; a memory
   * trick, the word's parts and common collocations out, for the learner to add to the notes.
   */
  @Post('memory-aid')
  @HttpCode(200)
  memoryAid(@CurrentUser() user: User, @Body() body: MemoryAidDto) {
    return this.agent.memoryAid(user.id, body)
  }

  /**
   * POST /api/agent/practice-questions: a few of the user's words, each with a kind of question,
   * in; the questions the helper wrote out. A question it could not write is left out.
   */
  @Post('practice-questions')
  @HttpCode(200)
  async practiceQuestions(@CurrentUser() user: User, @Body() body: PracticeQuestionsDto) {
    return { questions: await this.agent.practiceQuestions(user.id, body.items) }
  }

  /**
   * POST /api/agent/grade-sentence: a sentence the learner wrote with one of their words in
   * (their own, or a translation); the verdict, a short note and a better version out.
   */
  @Post('grade-sentence')
  @HttpCode(200)
  gradeSentence(@CurrentUser() user: User, @Body() body: GradeSentenceDto) {
    return this.agent.gradeSentence(user.id, body)
  }
}
