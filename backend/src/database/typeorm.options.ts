import { join } from 'node:path'
import type { DataSourceOptions } from 'typeorm'

/**
 * The single place that describes how to connect to PostgreSQL.
 * Used by the running app (database.module.ts) and by the migration CLI (data-source.ts).
 */
export function buildTypeOrmOptions(databaseUrl: string): DataSourceOptions {
  return {
    type: 'postgres',
    url: databaseUrl,
    // Any file named *.entity.ts anywhere in src/ is picked up as a table.
    entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    // Tables change only through migrations, never automatically.
    synchronize: false,
  }
}
