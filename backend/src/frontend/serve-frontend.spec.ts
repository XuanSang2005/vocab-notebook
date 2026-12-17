import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { HealthController } from '../health/health.controller'
import { ALWAYS_ASK, FOREVER } from './frontend.rules'
import { serveFrontend } from './serve-frontend'

describe('serveFrontend', () => {
  let dist: string
  let app: NestExpressApplication

  beforeEach(async () => {
    // A tiny stand-in for frontend/dist.
    dist = mkdtempSync(join(tmpdir(), 'inkling-dist-'))
    mkdirSync(join(dist, 'assets'))
    writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Inkling</title>')
    writeFileSync(join(dist, 'sw.js'), 'self.addEventListener("fetch", () => {})')
    writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log("app")')

    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: DataSource, useValue: { query: async () => [] } }],
    }).compile()
    app = moduleRef.createNestApplication<NestExpressApplication>()
    // The same order as main.ts.
    app.setGlobalPrefix('api')
    serveFrontend(app, dist)
    await app.init()
  })

  afterEach(async () => {
    await app.close()
    rmSync(dist, { recursive: true, force: true })
  })

  it('answers every page of the app with index.html, never kept', async () => {
    for (const path of ['/', '/app', '/app/topics/42', '/login?next=/app']) {
      const response = await request(app.getHttpServer()).get(path)
      expect(response.status).toBe(200)
      expect(response.text).toContain('<title>Inkling</title>')
      expect(response.headers['cache-control']).toBe(ALWAYS_ASK)
    }
  })

  it('keeps hashed assets forever but has the browser ask again for sw.js', async () => {
    const asset = await request(app.getHttpServer()).get('/assets/index-abc123.js')
    expect(asset.status).toBe(200)
    expect(asset.headers['cache-control']).toBe(FOREVER)

    const worker = await request(app.getHttpServer()).get('/sw.js')
    expect(worker.status).toBe(200)
    expect(worker.headers['cache-control']).toBe(ALWAYS_ASK)
  })

  it('leaves /api to the API, unknown addresses included', async () => {
    const health = await request(app.getHttpServer()).get('/api/health')
    expect(health.status).toBe(200)
    expect(health.body).toEqual({ status: 'ok', database: 'up' })

    const unknown = await request(app.getHttpServer()).get('/api/no-such-thing')
    expect(unknown.status).toBe(404)
    expect(unknown.headers['content-type']).toContain('application/json')
  })

  it('answers a missing file with 404, not with the page', async () => {
    const response = await request(app.getHttpServer()).get('/favicon.ico')
    expect(response.status).toBe(404)
    expect(response.text).not.toContain('<title>Inkling</title>')
  })

  it('refuses to start when the folder has no index.html', () => {
    expect(() => serveFrontend(app, join(dist, 'assets'))).toThrow(/no index.html/)
  })
})
