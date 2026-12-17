import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { SESSION_COOKIE } from '../auth/auth.rules'

/** Where the API docs are served: the page, and the OpenAPI document at /api/docs-json. */
export const API_DOCS_PATH = 'api/docs'

/**
 * True when the API docs should be served: API_DOCS=true or false decides; when it is not
 * set, everywhere but production (NODE_ENV=production, as in the Docker image).
 */
export function apiDocsEnabled(env: Record<string, string | undefined>): boolean {
  const setting = env.API_DOCS?.trim().toLowerCase()
  if (setting === 'true') return true
  if (setting === 'false') return false
  return env.NODE_ENV !== 'production'
}

/**
 * Serves the API docs at /api/docs when apiDocsEnabled says so. Request and response bodies
 * are described by the @nestjs/swagger plugin in nest-cli.json, from the DTO classes and
 * their comments, so the DTOs need no decorators of their own; operations are grouped by
 * controller name, so the controllers need no @ApiTags either.
 */
export function setUpApiDocs(app: INestApplication, env = process.env): void {
  if (!apiDocsEnabled(env)) return
  const config = new DocumentBuilder()
    .setTitle('Inkling API')
    .setDescription(
      'Every route answers 401 to a signed-out person unless it is public. Sign in to the ' +
        'app in the same browser and the session cookie is sent with "Try it out".',
    )
    .addCookieAuth(SESSION_COOKIE)
    .addSecurityRequirements('cookie')
    .build()
  const document = SwaggerModule.createDocument(app, config)
  SwaggerModule.setup(API_DOCS_PATH, app, document)
}
