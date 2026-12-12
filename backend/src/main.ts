import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  // Every route is served under /api, e.g. GET /api/health.
  app.setGlobalPrefix('api')
  await app.listen(process.env.PORT ?? 3000)
}

void bootstrap()
