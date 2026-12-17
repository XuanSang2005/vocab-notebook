import { ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { setUpApiDocs } from './api-docs/api-docs'
import { Logger } from 'nestjs-pino'
import { AppModule } from './app.module'
import { applyHttpSecurity } from './security/http-security'
import { serveFrontend } from './frontend/serve-frontend'
import { JSON_BODY_LIMIT, validationPipeOptions } from './validation/validation.options'

async function bootstrap() {
  // Lines logged while the app starts wait until pino (LoggingModule) takes over.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true })
  app.useLogger(app.get(Logger))
  // On SIGTERM (a container stopping) or Ctrl+C, the app closes in order: the reminder job
  // finishes its run, then the HTTP server and the database connections close.
  app.enableShutdownHooks()
  // Security headers on every answer, and TRUST_PROXY (see http-security.ts).
  applyHttpSecurity(app, app.get(ConfigService))
  // Room for an import of many words (see JSON_BODY_LIMIT).
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT })
  // Every route is served under /api, e.g. GET /api/health.
  app.setGlobalPrefix('api')
  // Every request body is checked against its DTO class; a bad body is answered with 400.
  app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
  // API docs at /api/docs, outside production (see api-docs.ts).
  setUpApiDocs(app)
  // The built frontend, when FRONTEND_DIR is set (the Docker image). Vite serves it in development.
  serveFrontend(app, process.env.FRONTEND_DIR)
  await app.listen(process.env.PORT ?? 3000)
}

void bootstrap()
