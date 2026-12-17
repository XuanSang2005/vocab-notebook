import { randomUUID } from 'node:crypto'
import { type INestApplication, Module, ValidationPipe } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import { TypeOrmModule } from '@nestjs/typeorm'
import request from 'supertest'
import { AppModule } from '../app.module'
import { DatabaseModule } from '../database/database.module'
import { buildTypeOrmOptions } from '../database/typeorm.options'
import { JSON_BODY_LIMIT, validationPipeOptions } from '../validation/validation.options'
import { testDatabaseUrl } from './test-database'

/** A browser of one signed-in person: it keeps their session cookie between requests. */
export type SignedInAgent = ReturnType<typeof request.agent>

/**
 * The real app (every module, the real SessionGuard and services) on the test database.
 * The only change is how the entities are found: from the modules that use them rather than
 * by file pattern, which would load the .ts files outside Vitest.
 */
export async function startApp(): Promise<INestApplication> {
  if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL is not set.')
  // Sign-up and sign-in answer 503 without it.
  process.env.SESSION_SECRET ??= 'integration-tests-only'

  @Module({
    imports: [
      TypeOrmModule.forRoot({
        ...buildTypeOrmOptions(testDatabaseUrl),
        entities: [],
        migrations: [],
        autoLoadEntities: true,
      }),
    ],
  })
  class TestDatabaseModule {}

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideModule(DatabaseModule)
    .useModule(TestDatabaseModule)
    .compile()

  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error'] })
  // The same options as the real app (main.ts).
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
  await app.init()
  return app
}

/** Makes a new account with an email and a password, and returns its signed-in browser. */
export async function signUp(app: INestApplication, name: string): Promise<SignedInAgent> {
  const agent = request.agent(app.getHttpServer())
  await agent
    .post('/api/auth/sign-up')
    .send({ name, email: `${randomUUID()}@example.test`, password: 'correct horse battery' })
    .expect(201)
  return agent
}
