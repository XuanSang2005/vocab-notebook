import Anthropic from '@anthropic-ai/sdk'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { WordsService } from '../words/words.service'
import { askAi, textOf } from './ai-call'
import { AI_CLIENT } from './ai-client'
import { MODEL } from './agent.service'
import { describeFocusWords, FOCUS_FORMAT, FOCUS_INSTRUCTIONS } from './focus.prompt'
import { isPhrase, readFocus } from './focus.rules'

/** Penny picking the key words of the learner's phrases (see focus.rules.ts). */
@Injectable()
export class FocusService {
  private readonly logger = new Logger(FocusService.name)

  constructor(
    @Inject(AI_CLIENT) private readonly ai: Anthropic,
    private readonly words: WordsService,
  ) {}

  /**
   * Has Penny pick key words for those of `wordIds` (words of `userId`) that are phrases and
   * have none yet, saves the usable ones and returns them. A word that is not the user's, has
   * key words already, or is a single word is left alone; so is one Penny gave no usable key
   * words for. Never asks the AI when there is nothing to ask.
   */
  async fill(userId: string, wordIds: string[]): Promise<Array<{ id: string; focus: string }>> {
    const mine = new Map((await this.words.findAll(userId)).map((word) => [word.id, word]))
    // In the order asked, each once.
    const words = [...new Set(wordIds)].flatMap((id) => {
      const word = mine.get(id)
      return word && !word.focus && isPhrase(word.term) ? [word] : []
    })
    if (words.length === 0) return []

    const response = await askAi(this.logger, () =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // A short, well-defined choice per phrase, made off screen: low effort is enough.
        output_config: { effort: 'low', format: FOCUS_FORMAT },
        system: FOCUS_INSTRUCTIONS,
        messages: [{ role: 'user', content: describeFocusWords(words) }],
      }),
    )
    if (response.stop_reason !== 'end_turn') {
      this.logger.warn(`The AI picked no key words (stop: ${response.stop_reason}).`)
      return []
    }

    const picked = readFocus(
      textOf(response),
      words.map((word) => word.term),
    )
    const saved: Array<{ id: string; focus: string }> = []
    for (const [index, word] of words.entries()) {
      const focus = picked[index]
      if (!focus) continue
      if (await this.words.setFocusIfNone(userId, word.id, focus))
        saved.push({ id: word.id, focus })
    }
    return saved
  }
}
