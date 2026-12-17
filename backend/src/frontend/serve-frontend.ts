import { existsSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { NextFunction, Request, Response } from 'express'
import { APP_PAGE_CSP } from '../security/http-security'
import { ALWAYS_ASK, cacheControlFor, isAppPage } from './frontend.rules'

/**
 * Serves the built frontend from `dir` (FRONTEND_DIR, set by the Dockerfile): its files as
 * they are, and index.html for every page of the app. Does nothing when `dir` is not given,
 * as in development, where Vite serves the frontend. Call it before the app starts listening.
 * Every file gets the app's Content-Security-Policy in place of the API's (see APP_PAGE_CSP).
 */
export function serveFrontend(app: NestExpressApplication, dir: string | undefined): void {
  if (!dir) return
  const root = resolve(dir)
  const indexHtml = join(root, 'index.html')
  if (!existsSync(indexHtml)) {
    throw new Error(`FRONTEND_DIR is ${root}, but there is no index.html in it.`)
  }

  app.useStaticAssets(root, {
    // "/" is a page of the app, answered below like the others.
    index: false,
    redirect: false,
    setHeaders: (response, path) => {
      response.setHeader('Cache-Control', cacheControlFor(relative(root, path)))
      response.setHeader('Content-Security-Policy', APP_PAGE_CSP)
    },
  })

  app.use((request: Request, response: Response, next: NextFunction) => {
    if (!isAppPage(request.method, request.path)) return next()
    response.setHeader('Cache-Control', ALWAYS_ASK)
    response.setHeader('Content-Security-Policy', APP_PAGE_CSP)
    // Given as a name inside `root`: with a whole path, Express refuses to send the file
    // when any folder on the way starts with a dot (e.g. /home/me/.apps/inkling).
    response.sendFile('index.html', { root, cacheControl: false })
  })
}
