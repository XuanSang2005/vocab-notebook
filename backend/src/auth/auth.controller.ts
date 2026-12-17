import {
  type AuthProvider,
  isAuthProvider,
  safeNextPath,
  type SignInFailure,
  type SignInMethod,
} from '@inkling/shared'
import { timingSafeEqual } from 'node:crypto'
import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common'
import type { CookieOptions, Request, Response } from 'express'
import { CountsAsSignInTry } from '../security/rate-limit'
import {
  NEXT_COOKIE,
  SESSION_COOKIE,
  SESSION_LIFETIME,
  STATE_COOKIE,
  STATE_LIFETIME,
} from './auth.rules'
import { AuthService } from './auth.service'
import { readCookie } from './cookies'
import { SignInDto } from './dto/sign-in.dto'
import { SignUpDto } from './dto/sign-up.dto'
import { Public } from './session.decorators'
import type { User } from './user.entity'

/**
 * Who is signed in, as GET /api/auth/session, sign-up and sign-in send it. The provider's own
 * id and the password hash stay here.
 */
interface SessionUser {
  id: string
  name: string
  email: string | null
  avatarUrl: string | null
  provider: SignInMethod
}

/**
 * The HTTP routes for signing in with Google or Facebook (OAuth 2, authorization code):
 *
 * 1. The sign-in page links to GET /api/auth/google. That sends the browser to Google.
 * 2. Google sends it back to GET /api/auth/google/callback with a `code`.
 * 3. The code is traded for the person's profile, a session cookie is set, and the browser
 *    is sent on to the notebook. If anything fails it is sent back to the sign-in page,
 *    which says why.
 *
 * Or with an email and a password: POST /api/auth/sign-up makes an account, POST
 * /api/auth/sign-in checks the password. Both set the same session cookie.
 *
 * The cookie cannot be read by scripts in the page (httpOnly); the page asks
 * GET /api/auth/session who is signed in. Every route here is open to signed-out people.
 */
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** GET /api/auth/session: `{ user }`, where `user` is null when nobody is signed in. */
  @Get('session')
  async session(@Req() request: Request): Promise<{ user: SessionUser | null }> {
    const user = await this.auth.userOfSession(readCookie(request, SESSION_COOKIE))
    return { user: user ? toSessionUser(user) : null }
  }

  /**
   * POST /api/auth/sign-up `{ name, email, password }`: makes an account, signs the person in
   * and answers 201 with `{ user }`. 400 for a bad field, 409 when the email has an account,
   * 429 after too many tries from one address (see rate-limit.ts).
   */
  @Post('sign-up')
  @CountsAsSignInTry()
  async signUp(
    @Body() body: SignUpDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: SessionUser }> {
    const user = await this.auth.signUp(body)
    this.startSession(user, request, response)
    return { user: toSessionUser(user) }
  }

  /**
   * POST /api/auth/sign-in `{ email, password }`: signs the person in and answers 200 with
   * `{ user }`, or 401 "Wrong email or password." for an unknown email or a wrong password.
   * 429 after too many tries from one address, so nobody can guess passwords at speed.
   */
  @Post('sign-in')
  @CountsAsSignInTry()
  @HttpCode(200)
  async signIn(
    @Body() body: SignInDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: SessionUser }> {
    const user = await this.auth.signIn(body)
    this.startSession(user, request, response)
    return { user: toSessionUser(user) }
  }

  /** POST /api/auth/sign-out: forgets who is signed in and answers 204 with no body. */
  @Post('sign-out')
  @HttpCode(204)
  signOut(@Req() request: Request, @Res({ passthrough: true }) response: Response): void {
    response.clearCookie(SESSION_COOKIE, cookieOptions(this.appUrl(request), '/'))
  }

  /**
   * GET /api/auth/:provider: sends the browser to Google or Facebook to sign in. `?next=` is
   * the notebook page to open afterwards (only pages under /app are accepted).
   */
  @Get(':provider')
  start(
    @Param('provider') name: string,
    @Query('next') next: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): void {
    const provider = parseProvider(name)
    const appUrl = this.appUrl(request)

    const started = this.auth.start(provider, callbackUrl(appUrl, provider))
    if (!started) {
      response.redirect(signInPage(appUrl, provider, 'not-set-up'))
      return
    }

    response.cookie(STATE_COOKIE, started.state, {
      ...cookieOptions(appUrl, '/api/auth'),
      maxAge: STATE_LIFETIME,
    })
    const nextPath = safeNextPath(next)
    if (nextPath) {
      response.cookie(NEXT_COOKIE, nextPath, {
        ...cookieOptions(appUrl, '/api/auth'),
        maxAge: STATE_LIFETIME,
      })
    }
    response.redirect(started.url)
  }

  /**
   * GET /api/auth/:provider/callback: where the provider sends the browser back to, with a
   * `code` (or an `error` when the person cancelled). Signs the person in and sends the
   * browser to the notebook, or back to the sign-in page with the reason.
   */
  @Get(':provider/callback')
  async finish(
    @Param('provider') name: string,
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') error: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const provider = parseProvider(name)
    const appUrl = this.appUrl(request)
    const expectedState = readCookie(request, STATE_COOKIE)
    const nextPath = safeNextPath(readCookie(request, NEXT_COOKIE)) ?? '/app'
    // The state is good for one try.
    response.clearCookie(STATE_COOKIE, cookieOptions(appUrl, '/api/auth'))
    if (readCookie(request, NEXT_COOKIE) !== undefined) {
      response.clearCookie(NEXT_COOKIE, cookieOptions(appUrl, '/api/auth'))
    }

    const fail = (reason: SignInFailure) => response.redirect(signInPage(appUrl, provider, reason))

    // Both providers say `access_denied` when the person presses "Cancel".
    if (error === 'access_denied') return fail('cancelled')
    // The state must be the one this browser was sent off with. Otherwise someone else
    // started this sign-in, and finishing it would sign the person in as them.
    if (typeof state !== 'string' || !expectedState || !sameText(state, expectedState)) {
      return fail('failed')
    }
    if (typeof code !== 'string' || code === '') return fail('failed')

    let user: User
    try {
      user = await this.auth.finish(provider, code, callbackUrl(appUrl, provider))
    } catch (cause) {
      this.auth.logFailure(provider, cause)
      return fail('failed')
    }

    this.startSession(user, request, response)
    response.redirect(`${appUrl}${nextPath}`)
  }

  /** Sets the session cookie that says `user` is signed in, for 30 days. */
  private startSession(user: User, request: Request, response: Response): void {
    response.cookie(SESSION_COOKIE, this.auth.sessionTokenFor(user), {
      ...cookieOptions(this.appUrl(request), '/'),
      maxAge: SESSION_LIFETIME,
    })
  }

  /**
   * The address of the app as the browser sees it: APP_URL when it is set, otherwise the host
   * the request came to. In development that is the Vite server, which passes /api on to here.
   */
  private appUrl(request: Request): string {
    return this.auth.appUrl() ?? `${request.protocol}://${request.get('host')}`
  }
}

/** The provider named in the URL, or 404 for any other name. */
function parseProvider(name: string): AuthProvider {
  if (!isAuthProvider(name)) throw new NotFoundException('Unknown sign-in provider.')
  return name
}

/** Where the provider sends the browser back to. Must be registered with the provider. */
function callbackUrl(appUrl: string, provider: AuthProvider): string {
  return `${appUrl}/api/auth/${provider}/callback`
}

/** The sign-in page, told why the sign-in did not work. */
function signInPage(appUrl: string, provider: AuthProvider, reason: SignInFailure): string {
  return `${appUrl}/login?error=${reason}&provider=${provider}`
}

/**
 * How both cookies are kept: out of reach of scripts (httpOnly), sent only over HTTPS when
 * the app is served over it, and not sent with requests made by other sites, except when the
 * person follows a link here (`lax`), which is how they come back from the provider.
 */
function cookieOptions(appUrl: string, path: string): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: appUrl.startsWith('https://'), path }
}

/** True when two texts are equal, compared in constant time. */
function sameText(a: string, b: string): boolean {
  const first = Buffer.from(a)
  const second = Buffer.from(b)
  return first.length === second.length && timingSafeEqual(first, second)
}

function toSessionUser(user: User): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    provider: user.provider,
  }
}
