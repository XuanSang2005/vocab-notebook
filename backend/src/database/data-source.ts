import 'dotenv/config'
import { DataSource } from 'typeorm'
import { buildTypeOrmOptions } from './typeorm.options'

// Used only by the TypeORM CLI (npm run migration:*). The app itself uses database.module.ts.
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.')

export default new DataSource(buildTypeOrmOptions(databaseUrl))
