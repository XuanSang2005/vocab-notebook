import type { ConfigService } from '@nestjs/config'
import type { NestExpressApplication } from '@nestjs/platform-express'
import helmet from 'helmet'

/** How long browsers keep to HTTPS once they have seen the app over it: 180 days, in seconds. */
const HSTS_MAX_AGE = 180 * 24 * 60 * 60

/**
 * The Content-Security-Policy of the app's own files (index.html, the scripts, sw.js…) when the
 * backend serves the built frontend (FRONTEND_DIR, the Docker image). It replaces the API's
 * policy, which allows nothing and would stop the page from running at all. sw.js needs it as
 * well: a service worker obeys the policy its own script came with, and under the API's it
 * could not fetch the files it keeps for offline use.
 *
 * Scripts, styles, fonts and requests come only from the app's own address. Pictures may also
 * come from any https: address, for the profile pictures Google and Facebook give. Inline
 * styles are allowed, since a few components set them; inline scripts are not.
 */
export const APP_PAGE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

/**
 * The Content-Security-Policy of the API docs page (/api/docs, outside production by default).
 * Swagger UI runs a script and styles of its own written into the page, so it needs inline
 * scripts and styles, which no page of the app gets.
 */
export const API_DOCS_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ')

/**
 * Security headers on every answer, and whether to believe a reverse proxy (TRUST_PROXY).
 * Used by main.ts and by the specs.
 *
 * The API sends only JSON and redirects (the Google and Facebook sign-in), never a page, so
 * the Content-Security-Policy allows nothing at all: should a browser ever render an
 * answer, it runs no script, loads nothing and cannot be framed. A redirect is not a page, so
 * the policy does not stand in its way. The built frontend and the API docs, which are pages,
 * put their own policy in its place (APP_PAGE_CSP, API_DOCS_CSP). HSTS leaves other subdomains alone, since the app may
 * share its domain with sites that do not speak HTTPS.
 */
export function applyHttpSecurity(
  app: NestExpressApplication,
  config: Pick<ConfigService, 'get'>,
): void {
  app.set('trust proxy', parseTrustProxy(config.get<string>('TRUST_PROXY')))
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      strictTransportSecurity: { maxAge: HSTS_MAX_AGE, includeSubDomains: false },
      // The same as frame-ancestors above, for browsers that predate it.
      xFrameOptions: { action: 'deny' },
    }),
  )
}

/**
 * The Express `trust proxy` setting from TRUST_PROXY. Behind a reverse proxy every request
 * seems to come from the proxy, over plain HTTP. Trusting the proxy makes Express read the
 * person's address (which the rate limit counts by) and the protocol (which decides whether
 * cookies are Secure) from the X-Forwarded-* headers it adds.
 *
 * - empty, `false` or `0`: trust no proxy (the default). The headers are ignored, since anyone
 *   could send them.
 * - a number, e.g. `1`: trust that many proxies in front of the app.
 * - `true`: trust every proxy. Only when nothing can reach the app except through them.
 * - anything else is handed to Express as it is: addresses or ranges, e.g. `loopback` or
 *   `10.0.0.0/8, 127.0.0.1`.
 */
export function parseTrustProxy(value: string | undefined): boolean | number | string {
  const text = value?.trim() ?? ''
  if (text === '' || text === 'false') return false
  if (text === 'true') return true
  if (/^\d+$/.test(text)) {
    const hops = Number(text)
    return hops === 0 ? false : hops
  }
  return text
}
