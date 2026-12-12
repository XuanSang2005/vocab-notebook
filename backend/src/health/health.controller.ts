import { Controller, Get, ServiceUnavailableException } from '@nestjs/common'
import { DataSource } from 'typeorm'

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
