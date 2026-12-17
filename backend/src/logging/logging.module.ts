import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { LoggerModule } from 'nestjs-pino'
import { buildLoggerParams } from './logging.options'

/**
 * Logs through pino (see logging.options.ts): every request gets an id, and main.ts makes
 * pino the app's logger, so each `new Logger(...)` in the code writes through it too.
 */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        buildLoggerParams({
          LOG_LEVEL: config.get<string>('LOG_LEVEL'),
          NODE_ENV: config.get<string>('NODE_ENV'),
        }),
    }),
  ],
})
export class LoggingModule {}
