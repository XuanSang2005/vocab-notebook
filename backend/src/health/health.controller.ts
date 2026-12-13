import { Controller, Get, ServiceUnavailableException } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { Public } from '../auth/session.decorators'

/** Open to anyone, signed in or not: it says nothing about anybody's notebook. */
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  /** GET /api/health: reports whether the server and the database are reachable. */
  @Get()
  async check() {
    try {
      await this.dataSource.query('SELECT 1')
    } catch {
      throw new ServiceUnavailableException({ status: 'error', database: 'down' })
    }
    return { status: 'ok', database: 'up' }
  }
}
