import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DataSource, type MigrationInterface } from 'typeorm'
import { assertIsTestDatabase, testDatabaseUrl } from './test-database'

const MIGRATIONS_DIR = join(__dirname, '..', 'database', 'migrations')

/**
 * Runs once before the integration tests: empties the test database and builds it again with
 * every migration, so each run starts from the schema the migrations make and nothing else.
 */
export default async function setup(): Promise<void> {
  if (!testDatabaseUrl) {
    console.info('TEST_DATABASE_URL is not set, so the integration tests are skipped.')
    return
  }
  assertIsTestDatabase(testDatabaseUrl)

  const dataSource = new DataSource({
    type: 'postgres',
    url: testDatabaseUrl,
    migrations: await loadMigrations(),
    installExtensions: false,
  })
  await dataSource.initialize()
  try {
    await dataSource.query('DROP SCHEMA public CASCADE')
    await dataSource.query('CREATE SCHEMA public')
    await dataSource.runMigrations({ transaction: 'all' })
  } finally {
    await dataSource.destroy()
  }
}

/**
 * Every migration class in database/migrations. They are imported here rather than found by
 * TypeORM's file pattern because TypeORM would load the .ts files outside Vitest, which
 * cannot read them.
 */
async function loadMigrations(): Promise<Array<new () => MigrationInterface>> {
  const files = readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith('.ts'))
  const modules = await Promise.all(
    files.map((file) => import(join(MIGRATIONS_DIR, file)) as Promise<Record<string, unknown>>),
  )
  return modules.flatMap((module) =>
    Object.values(module).filter(
      (value): value is new () => MigrationInterface => typeof value === 'function',
    ),
  )
}
