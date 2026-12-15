import { Module } from '@nestjs/common'
import { TopicsModule } from '../topics/topics.module'
import { WordsModule } from '../words/words.module'
import { AgentController } from './agent.controller'
import { AgentService } from './agent.service'
import { aiClientProvider } from './ai-client'
import { StoryController } from './story.controller'
import { StoryService } from './story.service'

/**
 * Penny, the in-app helper: a chat route and a proof-reading route, both answered by Claude.
 * It reads the notebook through the topics and words services.
 */
@Module({
  imports: [TopicsModule, WordsModule],
  controllers: [AgentController, StoryController],
  providers: [AgentService, StoryService, aiClientProvider],
})
export class AgentModule {}
