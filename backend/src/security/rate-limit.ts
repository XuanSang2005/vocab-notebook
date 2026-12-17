import { type ExecutionContext, Injectable, Module, SetMetadata } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD, Reflector } from '@nestjs/core'
import {
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  ThrottlerModule,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler'
import type { Response } from 'express'

/** How many requests one address may send to any one route in a minute, unless .env says otherwise. */
export const DEFAULT_REQUESTS_PER_MINUTE = 300

/**
 * How many times one address may try a password (sign in or sign up) in a minute, unless .env
 * says otherwise. Enough for a person who mistypes; far too few to guess a password.
 */
export const DEFAULT_SIGN_IN_TRIES_PER_MINUTE = 10

const MINUTE = 60_000

/** The metadata key @CountsAsSignInTry() sets; the `sign-in` limit reads it. */
const SIGN_IN_TRY = 'vocab-notebook:sign-in-try'

/**
 * Marks a route where someone tries a password: it falls under the strict `sign-in` limit as
 * well as the general one. All such routes share one count per address, so switching between
 * signing in and signing up does not buy more guesses.
 */
export const CountsAsSignInTry = () => SetMetadata(SIGN_IN_TRY, true)

const reflector = new Reflector()

function isSignInTry(context: ExecutionContext): boolean {
  return (
    reflector.getAllAndOverride<boolean | undefined>(SIGN_IN_TRY, [
      context.getHandler(),
      context.getClass(),
    ]) === true
  )
}

/**
 * The limits, from backend/.env (see .env.example):
 *
 * - `default`: RATE_LIMIT_PER_MINUTE requests a minute from one address to any one route.
 *   Generous; it only stops a script that floods the server.
 * - `sign-in`: SIGN_IN_TRIES_PER_MINUTE tries a minute from one address on the routes marked
 *   @CountsAsSignInTry(), so nobody can guess passwords at speed.
 *
 * The address is the request's IP. Behind a reverse proxy every request seems to come from the
 * proxy until TRUST_PROXY is set (see http-security.ts). The counts are kept in memory, so they
 * start again when the server restarts, and each server counts on its own.
 */
export function rateLimitOptions(config: Pick<ConfigService, 'get'>): ThrottlerModuleOptions {
  return {
    throttlers: [
      {
        name: 'default',
        ttl: MINUTE,
        limit: positiveWhole(config, 'RATE_LIMIT_PER_MINUTE', DEFAULT_REQUESTS_PER_MINUTE),
      },
      {
        name: 'sign-in',
        ttl: MINUTE,
        limit: positiveWhole(config, 'SIGN_IN_TRIES_PER_MINUTE', DEFAULT_SIGN_IN_TRIES_PER_MINUTE),
        skipIf: (context) => !isSignInTry(context),
        // One count per address for all the sign-in routes, not one per route.
        generateKey: (_context, tracker, name) => `${name}:${tracker}`,
      },
    ],
    // The frontend shows this message to the person as it is.
    errorMessage: tooManyMessage,
    // No X-RateLimit-* headers on every answer; a 429 says when to try again (RateLimitGuard).
    setHeaders: false,
  }
}

/** The message of a 429: what happened, and how long to wait. */
function tooManyMessage(context: ExecutionContext, detail: ThrottlerLimitDetail): string {
  const wait = waitText(detail.timeToBlockExpire)
  return isSignInTry(context)
    ? `Too many sign-in tries. Please wait ${wait} and try again.`
    : `Too many requests. Please wait ${wait} and try again.`
}

/** "a minute", "12 seconds", "a second". */
function waitText(seconds: number): string {
  if (seconds >= 60) return seconds < 120 ? 'a minute' : `${Math.ceil(seconds / 60)} minutes`
  return seconds <= 1 ? 'a second' : `${seconds} seconds`
}

/**
 * A whole number above zero from .env, or `fallback` when it is not set. Anything else stops
 * the server at start-up, so a typo cannot quietly turn a limit off.
 */
function positiveWhole(config: Pick<ConfigService, 'get'>, name: string, fallback: number): number {
  const value = config.get<string | number | undefined>(name)
  if (value === undefined || String(value).trim() === '') return fallback
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) {
    throw new Error(`${name} must be a whole number above 0, not "${String(value)}".`)
  }
  return number
}

/**
 * The throttler's guard, but a 429 always carries the standard Retry-After header (in
 * seconds). The library's own would name it Retry-After-sign-in for the `sign-in` limit.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Retry-After', detail.timeToBlockExpire)
    await super.throwThrottlingException(context, detail)
  }
}

/**
 * Limits how often one address may call the API (see rateLimitOptions). A request over a
 * limit is answered 429 with a message for the person and a Retry-After header.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({ inject: [ConfigService], useFactory: rateLimitOptions }),
  ],
  providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class RateLimitModule {}
