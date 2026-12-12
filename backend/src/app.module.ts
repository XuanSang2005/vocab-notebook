import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { DatabaseModule } from './database/database.module'
import { HealthModule } from './health/health.module'
import { WordsModule } from './words/words.module'

/** Root module. Every feature module must be listed in `imports` to be active. */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule, HealthModule, WordsModule],
})
export class AppModule {}
