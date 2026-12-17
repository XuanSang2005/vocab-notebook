import { ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { setUpApiDocs } from './api-docs/api-docs'
import { AppModule } from './app.module'
import { JSON_BODY_LIMIT, validationPipeOptions } from './validation/validation.options'

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule)
  // Room for an import of many words (see JSON_BODY_LIMIT).
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT })
  // Every route is served under /api, e.g. GET /api/health.
  app.setGlobalPrefix('api')
  // Every request body is checked against its DTO class; a bad body is answered with 400.
  app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
  // API docs at /api/docs, outside production (see api-docs.ts).
  setUpApiDocs(app)
  await app.listen(process.env.PORT ?? 3000)
}

void bootstrap()
