import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { HealthController } from '../health/health.controller'
import { apiDocsEnabled, setUpApiDocs } from './api-docs'

describe('apiDocsEnabled', () => {
  it('serves the docs everywhere but production by default', () => {
    expect(apiDocsEnabled({})).toBe(true)
    expect(apiDocsEnabled({ NODE_ENV: 'development' })).toBe(true)
    expect(apiDocsEnabled({ NODE_ENV: 'production' })).toBe(false)
  })

  it('follows API_DOCS when it is set', () => {
    expect(apiDocsEnabled({ NODE_ENV: 'production', API_DOCS: 'true' })).toBe(true)
    expect(apiDocsEnabled({ API_DOCS: 'false' })).toBe(false)
    expect(apiDocsEnabled({ NODE_ENV: 'production', API_DOCS: ' TRUE ' })).toBe(true)
  })
})

describe('setUpApiDocs', () => {
  let app: INestApplication

  async function startApp(env: Record<string, string | undefined>) {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: DataSource, useValue: { query: async () => [] } }],
    }).compile()
    app = moduleRef.createNestApplication()
    app.setGlobalPrefix('api')
    setUpApiDocs(app, env)
    await app.init()
  }

  afterEach(async () => {
    await app.close()
  })

  it('serves the OpenAPI document, grouped by controller', async () => {
    await startApp({})

    const page = await request(app.getHttpServer()).get('/api/docs')
    expect(page.status).toBe(200)

    const json = await request(app.getHttpServer()).get('/api/docs-json')
    expect(json.status).toBe(200)
    expect(json.body.info.title).toBe('Inkling API')
    expect(json.body.paths['/api/health'].get.tags).toEqual(['Health'])
  })

  it('serves nothing in production', async () => {
    await startApp({ NODE_ENV: 'production' })

    const response = await request(app.getHttpServer()).get('/api/docs-json')
    expect(response.status).toBe(404)
  })
})
