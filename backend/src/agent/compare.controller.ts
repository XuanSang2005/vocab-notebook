import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { CompareService } from './compare.service'
import { CompareWordsDto } from './dto/compare-words.dto'

/** Penny's comparison card for two words the learner mixes up. Kept apart from AgentController. */
@Controller('agent')
export class CompareController {
  constructor(private readonly compareService: CompareService) {}

  /**
   * POST /api/agent/compare-words: the ids of two of the signed-in user's words in; what tells
   * them apart (in Vietnamese) and one English example sentence per word out. Written once
   * per pair and kept; written again when either word's term or meaning changes.
   */
  @Post('compare-words')
  @HttpCode(200)
  compare(@CurrentUser() user: User, @Body() body: CompareWordsDto) {
    return this.compareService.compare(user.id, body.wordIds)
  }
}
