import { existsSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { NextFunction, Request, Response } from 'express'
import { ALWAYS_ASK, cacheControlFor, isAppPage } from './frontend.rules'

/**
 * Serves the built frontend from `dir` (FRONTEND_DIR, set by the Dockerfile): its files as
 * they are, and index.html for every page of the app. Does nothing when `dir` is not given,
 * as in development, where Vite serves the frontend. Call it before the app starts listening.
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
    },
  })

  app.use((request: Request, response: Response, next: NextFunction) => {
    if (!isAppPage(request.method, request.path)) return next()
    response.setHeader('Cache-Control', ALWAYS_ASK)
    response.sendFile(indexHtml, { cacheControl: false })
  })
}
