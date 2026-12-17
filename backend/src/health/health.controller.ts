import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { Public } from '../auth/session.decorators'

/**
 * How long the database gets to answer. A container orchestrator calls this every few seconds
 * and gives up after a few more: a database that hangs must count as down, not as a check
 * that never answers.
 */
export const HEALTH_DATABASE_TIMEOUT_MS = 2000

/** Open to anyone, signed in or not: it says nothing about anybody's notebook. */
@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name)

  constructor(private readonly dataSource: DataSource) {}

  /**
   * GET /api/health: 200 `{ status: 'ok', database: 'up' }` when the server and the database
   * answer, 503 `{ status: 'error', database: 'down' }` when the database does not answer
   * `SELECT 1` within HEALTH_DATABASE_TIMEOUT_MS, so an orchestrator stops sending traffic.
   */
  @Get()
  async check() {
    try {
      await withTimeout(this.dataSource.query('SELECT 1'), HEALTH_DATABASE_TIMEOUT_MS)
    } catch (error) {
      this.logger.warn(`Health check: the database did not answer: ${(error as Error).message}`)
      throw new ServiceUnavailableException({ status: 'error', database: 'down' })
    }
    return { status: 'ok', database: 'up' }
  }
}

/** `work`, or an error once `ms` milliseconds have passed without it settling. */
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}
