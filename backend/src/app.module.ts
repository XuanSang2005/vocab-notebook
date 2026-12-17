import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { AgentModule } from './agent/agent.module'
import { AuthModule } from './auth/auth.module'
import { DatabaseModule } from './database/database.module'
import { HealthModule } from './health/health.module'
import { LibraryModule } from './library/library.module'
import { LoggingModule } from './logging/logging.module'
import { ProgressModule } from './progress/progress.module'
import { RemindersModule } from './reminders/reminders.module'
import { ReviewsModule } from './reviews/reviews.module'
import { TopicsModule } from './topics/topics.module'
import { WordsModule } from './words/words.module'

/** Root module. Every feature module must be listed in `imports` to be active. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggingModule,
    DatabaseModule,
    HealthModule,
    AuthModule,
    TopicsModule,
    WordsModule,
    LibraryModule,
    ReviewsModule,
    ProgressModule,
    AgentModule,
    RemindersModule,
  ],
})
export class AppModule {}
