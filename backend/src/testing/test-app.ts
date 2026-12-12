import { type INestApplication, type Provider, ValidationPipe } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource } from 'typeorm'
import { AuthService } from '../auth/auth.service'
import { SessionGuard } from '../auth/session.guard'
import type { User } from '../auth/user.entity'
import { LibraryCopyController } from '../library/library-copy.controller'
import { LibraryCopyService } from '../library/library-copy.service'
import { LibraryController } from '../library/library.controller'
import { LibraryService } from '../library/library.service'
import { Topic } from '../topics/topic.entity'
import { TopicsController } from '../topics/topics.controller'
import { TopicsService } from '../topics/topics.service'
import { JSON_BODY_LIMIT, validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { WordsController } from '../words/words.controller'
import { WordsService } from '../words/words.service'
import { FakeDatabase } from './fake-database'

/**
 * Who the specs' requests come from. The app's real SessionGuard guards every route, but it
 * asks this object who is signed in instead of reading a session cookie, so a spec needs no
 * cookies.
 *
 * Signed in by default, as `user` (a row of the fake `users` table). To act as someone else:
 * `session.user = session.addUser('Bob')`, or use `signInAs`; for a signed-out visitor:
 * `session.user = null`.
 */
export interface TestSession {
  /** The user the requests come from; null when nobody is signed in. Assign to switch. */
  user: User | null
  /** Providers for `Test.createTestingModule`: the app's guard, fed by this session. */
  readonly providers: Provider[]
  /** Adds another user to the fake database (without signing in as them) and returns them. */
  addUser(name?: string): User
  /** Adds another user and signs in as them. Returns them. */
  signInAsNewUser(name?: string): User
}

/**
 * A session signed in as a new user of `database`. For a spec that builds its own testing
 * module: put `...session.providers` in its `providers`, and every route that is not
 * @Public() answers 401 once `session.user` is null.
 */
export function createTestSession(database: FakeDatabase): TestSession {
  const session: TestSession = {
    user: database.addUser({ name: 'Ada Lovelace' }),
    providers: [
      { provide: APP_GUARD, useClass: SessionGuard },
      // SessionGuard asks AuthService who the cookie belongs to; here the answer is `user`.
      {
        provide: AuthService,
        useValue: { userOfSession: async () => session.user },
      },
    ],
    addUser: (name = 'Bob Builder') => database.addUser({ name }),
    signInAsNewUser: (name) => {
      session.user = session.addUser(name)
      return session.user
    },
  }
  return session
}

/**
 * Starts the topics, words and library APIs on an empty fake database. They are started
 * together because each needs the others: a word is put in a topic, a topic counts its
 * words, and the library shows the topics that were shared (and copies them).
 *
 * Requests come from a signed-in user (`session.user`); see TestSession to act as another
 * user or as a signed-out visitor.
 *
 * As in the other specs there is no /api prefix: that is added in main.ts.
 */
export async function createTestApp(): Promise<{
  app: INestApplication
  database: FakeDatabase
  session: TestSession
}> {
  const database = new FakeDatabase()
  const session = createTestSession(database)
  const moduleRef = await Test.createTestingModule({
    controllers: [TopicsController, WordsController, LibraryController, LibraryCopyController],
    providers: [
      ...session.providers,
      TopicsService,
      WordsService,
      LibraryService,
      LibraryCopyService,
      { provide: getRepositoryToken(Topic), useValue: database.topics },
      { provide: getRepositoryToken(Word), useValue: database.words },
      // The fake database stands in for the DataSource: it runs transactions.
      { provide: DataSource, useValue: database },
    ],
  }).compile()

  const app = moduleRef.createNestApplication<NestExpressApplication>()
  // The same options as the real app (main.ts).
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT })
  app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
  await app.init()
  return { app, database, session }
}
