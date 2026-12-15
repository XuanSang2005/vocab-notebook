import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { TopicsModule } from '../topics/topics.module'
import { WordsModule } from '../words/words.module'
import { AgentController } from './agent.controller'
import { AgentService } from './agent.service'
import { aiClientProvider } from './ai-client'
import { CompareController } from './compare.controller'
import { CompareService } from './compare.service'
import { WordComparison } from './word-comparison.entity'

/**
 * Penny, the in-app helper: a chat route and a proof-reading route, both answered by Claude.
 * It reads the notebook through the topics and words services.
 */
@Module({
  // word_comparisons: Penny's kept comparison cards (compare.service.ts).
  imports: [TopicsModule, WordsModule, TypeOrmModule.forFeature([WordComparison])],
  controllers: [AgentController, CompareController],
  providers: [AgentService, CompareService, aiClientProvider],
})
export class AgentModule {}
