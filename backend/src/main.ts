import { ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { AppModule } from './app.module'
import { applyHttpSecurity } from './security/http-security'
import { JSON_BODY_LIMIT, validationPipeOptions } from './validation/validation.options'

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule)
  // Security headers on every answer, and TRUST_PROXY (see http-security.ts).
  applyHttpSecurity(app, app.get(ConfigService))
  // Room for an import of many words (see JSON_BODY_LIMIT).
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT })
  // Every route is served under /api, e.g. GET /api/health.
  app.setGlobalPrefix('api')
  // Every request body is checked against its DTO class; a bad body is answered with 400.
  app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
  await app.listen(process.env.PORT ?? 3000)
}

void bootstrap()
