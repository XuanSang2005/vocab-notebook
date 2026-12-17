import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Params } from 'nestjs-pino'
import type { LevelWithSilent } from 'pino'

/** The header a request id comes in on (from a proxy) and goes back out on. */
export const REQUEST_ID_HEADER = 'x-request-id'

/**
 * An incoming request id is kept only when it looks like one: a proxy's id is worth keeping,
 * so its logs and ours can be matched, but whatever a client puts in the header ends up in
 * every log line, so nothing long and no line breaks or spaces.
 */
const REQUEST_ID_SHAPE = /^[\w.:-]{1,128}$/

/**
 * Where secrets would show up in a log line, and are replaced by "[Redacted]": the session
 * cookie and any authorization header of a request, the cookie a response sets, and a
 * password anywhere one level deep (a request body logged by hand, say). Request bodies are
 * not logged on their own.
 */
export const REDACTED_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  'password',
  '*.password',
  'req.body.password',
]

const LEVELS: LevelWithSilent[] = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']

/** What the logging depends on in the environment (backend/.env). */
export interface LoggingEnv {
  /** One of pino's levels; `info` when unset or unknown. */
  LOG_LEVEL?: string
  /** `production` writes one JSON object per line, for a log collector; anything else is pretty. */
  NODE_ENV?: string
}

/** The level to log at: LOG_LEVEL if it is one of pino's, else `info`. */
export function logLevel(env: LoggingEnv): LevelWithSilent {
  const level = env.LOG_LEVEL?.trim().toLowerCase()
  return LEVELS.find((known) => known === level) ?? 'info'
}

/**
 * The request's id: the one a proxy sent in X-Request-Id if it looks like one, else a new
 * uuid. It is sent back in the same response header, so a person reporting a problem (or the
 * proxy) can quote it, and it is put on every log line written while the request is handled.
 */
export function requestId(req: IncomingMessage, res: ServerResponse): string {
  const incoming = req.headers[REQUEST_ID_HEADER]
  const id =
    typeof incoming === 'string' && REQUEST_ID_SHAPE.test(incoming) ? incoming : randomUUID()
  res.setHeader(REQUEST_ID_HEADER, id)
  return id
}

/**
 * The options for nestjs-pino (LoggerModule): one log line per request, at `warn` for a 4xx
 * answer and `error` for a 5xx, and none for health checks, which a container orchestrator
 * sends every few seconds. Lines written during a request (by any `new Logger(...)`) carry
 * only its `reqId`, not the whole request again.
 */
export function buildLoggerParams(env: LoggingEnv): Params {
  return {
    pinoHttp: {
      level: logLevel(env),
      redact: REDACTED_PATHS,
      genReqId: requestId,
      quietReqLogger: true,
      customLogLevel: (_req, res, error) => {
        if (error || res.statusCode >= 500) return 'error'
        if (res.statusCode >= 400) return 'warn'
        return 'info'
      },
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      // In development, one readable line per entry instead of JSON.
      transport:
        env.NODE_ENV === 'production'
          ? undefined
          : { target: 'pino-pretty', options: { singleLine: true, ignore: 'pid,hostname' } },
    },
  }
}
