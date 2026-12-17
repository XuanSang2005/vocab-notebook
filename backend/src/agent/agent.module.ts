import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { TopicsModule } from '../topics/topics.module'
import { WordsModule } from '../words/words.module'
import { AgentController } from './agent.controller'
import { AgentService } from './agent.service'
import { aiClientProvider } from './ai-client'
import { AiService } from './ai.service'
import { AiUsage } from './ai-usage.entity'
import { CompareController } from './compare.controller'
import { CompareService } from './compare.service'
import { FocusController } from './focus.controller'
import { FocusService } from './focus.service'
import { WordComparison } from './word-comparison.entity'
import { StoryController } from './story.controller'
import { StoryService } from './story.service'
import { TalkController } from './talk.controller'
import { TalkService } from './talk.service'

/**
 * Penny, the in-app helper: a chat route and a proof-reading route, both answered by Claude.
 * It reads the notebook through the topics and words services.
 */
@Module({
  // word_comparisons: Penny's kept comparison cards (compare.service.ts).
  // ai_usage: the tokens of every AI call, and the daily limit (ai.service.ts).
  imports: [TopicsModule, WordsModule, TypeOrmModule.forFeature([WordComparison, AiUsage])],
  controllers: [
    AgentController,
    CompareController,
    FocusController,
    StoryController,
    TalkController,
  ],
  providers: [
    AiService,
    AgentService,
    CompareService,
    FocusService,
    StoryService,
    TalkService,
    aiClientProvider,
  ],
})
export class AgentModule {}
