import { ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { validationPipeOptions } from './validation/validation.options'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  // Every route is served under /api, e.g. GET /api/health.
  app.setGlobalPrefix('api')
  // Every request body is checked against its DTO class; a bad body is answered with 400.
  app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
  await app.listen(process.env.PORT ?? 3000)
}

void bootstrap()
