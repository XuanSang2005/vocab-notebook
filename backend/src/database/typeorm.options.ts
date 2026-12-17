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
    // The uuid ids are made by gen_random_uuid(), which is built into PostgreSQL 13 and newer.
    // Saying so keeps `migration:generate` from asking for uuid-ossp's uuid_generate_v4(),
    // and the app never tries to install an extension it does not need.
    uuidExtension: 'pgcrypto',
    installExtensions: false,
  }
}
