import { type AuthProvider, USER_LIMITS } from '@inkling/shared'
import { randomBytes } from 'node:crypto'
import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { isUUID } from 'class-validator'
import { IsNull, Repository } from 'typeorm'
import { isUniqueViolation } from '../database/postgres-errors'
import { Topic } from '../topics/topic.entity'
import { Word } from '../words/word.entity'
import { AUTH_MESSAGES, normaliseEmail, SESSION_LIFETIME } from './auth.rules'
import type { SignInDto } from './dto/sign-in.dto'
import type { SignUpDto } from './dto/sign-up.dto'
import { authorizeUrl, OAuthClient, type ProviderKeys } from './oauth-client'
import { decoyHash, hashPassword, verifyPassword } from './password'
import { createSessionToken, readSessionToken } from './session-token'
import { User } from './user.entity'

/** The names of the two keys of each provider in backend/.env. */
const KEY_NAMES: Record<AuthProvider, { clientId: string; clientSecret: string }> = {
  google: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
  facebook: { clientId: 'FACEBOOK_APP_ID', clientSecret: 'FACEBOOK_APP_SECRET' },
}

/** The first `max` characters, counted the way PostgreSQL's varchar(n) counts them. */
function cut(text: string, max: number): string {
  return Array.from(text).slice(0, max).join('')
}

/**
 * Signing in with Google or Facebook or with an email and a password, and knowing who is
 * signed in afterwards. The controller calls this; it knows nothing of cookies or redirects.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly config: ConfigService,
    private readonly oauth: OAuthClient,
  ) {}

  /**
   * The address of this app as the browser sees it, without a slash at the end: APP_URL from
   * backend/.env, or null when it is not set (the controller then uses the request's host).
   */
  appUrl(): string | null {
    return this.setting('APP_URL')?.replace(/\/+$/, '') ?? null
  }

  /**
   * The first step: where to send the person, and the `state` to remember until they come
   * back. Null when this server has no keys for the provider, or no SESSION_SECRET.
   */
  start(provider: AuthProvider, redirectUri: string): { url: string; state: string } | null {
    const keys = this.keysOf(provider)
    if (!keys || !this.setting('SESSION_SECRET')) return null

    // A value nobody can guess. The provider hands it back, which proves the person coming
    // back is the one who left from this browser (see the controller).
    const state = randomBytes(32).toString('hex')
    return { url: authorizeUrl(provider, keys.clientId, redirectUri, state), state }
  }

  /**
   * The last step: trades the `code` the person came back with for their profile, and finds
   * their user, or makes one the first time. Rejects when the provider refuses the code.
   */
  async finish(provider: AuthProvider, code: string, redirectUri: string): Promise<User> {
    const keys = this.keysOf(provider)
    if (!keys) throw new Error(`No keys for ${provider}.`)

    const profile = await this.oauth.fetchProfile(provider, keys, code, redirectUri)
    if (profile.id === '' || profile.id.length > USER_LIMITS.providerIdMax) {
      throw new Error(`${provider} sent no usable id.`)
    }

    const known = await this.users.findOneBy({ provider, providerId: profile.id })
    const user =
      known ?? this.users.create({ provider, providerId: profile.id, passwordHash: null })
    // The name, email and picture follow the provider at every sign-in.
    user.name = cut(profile.name.trim(), USER_LIMITS.nameMax) || 'Learner'
    user.email = profile.email ? cut(profile.email.trim(), USER_LIMITS.emailMax) : null
    user.avatarUrl = profile.avatarUrl
    return known ? this.users.save(user) : this.saveNewUser(user)
  }

  /**
   * Makes an account with an email and a password. `input` has been checked and trimmed by
   * SignUpDto. Throws ConflictException (409) when the email already has an account.
   */
  async signUp(input: SignUpDto): Promise<User> {
    this.checkSessionsWork()
    const email = normaliseEmail(input.email)
    if (await this.users.findOneBy({ provider: 'email', providerId: email })) {
      throw new ConflictException(AUTH_MESSAGES.emailTaken)
    }

    const user = this.users.create({
      provider: 'email',
      providerId: email,
      name: input.name,
      email,
      avatarUrl: null,
      passwordHash: await hashPassword(input.password),
    })
    try {
      return await this.saveNewUser(user)
    } catch (error) {
      // Two sign-ups with the same email at the same moment: the unique index has the last word.
      if (isUniqueViolation(error)) throw new ConflictException(AUTH_MESSAGES.emailTaken)
      throw error
    }
  }

  /**
   * The user with this email and password. Throws UnauthorizedException (401) with the same
   * message whether the email is unknown or the password is wrong, after the same amount of
   * work, so the answer does not tell which emails have an account.
   */
  async signIn(input: SignInDto): Promise<User> {
    this.checkSessionsWork()
    const user = await this.users.findOneBy({
      provider: 'email',
      providerId: normaliseEmail(input.email),
    })
    const stored = user?.passwordHash ?? (await decoyHash())
    const matches = await verifyPassword(input.password, stored)
    if (!user?.passwordHash || !matches) {
      throw new UnauthorizedException(AUTH_MESSAGES.wrongCredentials)
    }
    return user
  }

  /** The value for the session cookie of `user`, good for 30 days. */
  sessionTokenFor(user: User): string {
    return createSessionToken(user.id, Date.now() + SESSION_LIFETIME, this.secret())
  }

  /**
   * Who a session cookie belongs to. Null when there is no cookie, it was not made by this
   * server, it has expired, or the user is gone.
   */
  async userOfSession(token: string | undefined): Promise<User | null> {
    const secret = this.setting('SESSION_SECRET')
    if (!secret) return null

    const userId = readSessionToken(token, secret)
    if (userId === null || !isUUID(userId)) return null
    return this.users.findOneBy({ id: userId })
  }

  /** Writes down why a sign-in failed. Never the code or the keys, only the provider's words. */
  logFailure(provider: AuthProvider, cause: unknown): void {
    const reason = cause instanceof Error ? cause.message : String(cause)
    this.logger.error(`Sign-in with ${provider} failed: ${reason}`)
  }

  /**
   * Inserts a user who signs in for the first time. The very first user of this server also
   * gets the words and topics that belong to nobody (the ones from before there were
   * accounts), in the same transaction, so they are claimed once or not at all. Later users
   * start with an empty notebook, and ownerless rows stay hidden from everyone.
   */
  private saveNewUser(user: User): Promise<User> {
    return this.users.manager.transaction(async (manager) => {
      const users = manager.getRepository(User)
      const saved = await users.save(user)
      if ((await users.count()) === 1) {
        await manager.getRepository(Word).update({ userId: IsNull() }, { userId: saved.id })
        await manager.getRepository(Topic).update({ userId: IsNull() }, { userId: saved.id })
      }
      return saved
    })
  }

  /** Throws 503 when there is no SESSION_SECRET: a sign-in could not be remembered. */
  private checkSessionsWork(): void {
    if (!this.setting('SESSION_SECRET')) {
      throw new ServiceUnavailableException(AUTH_MESSAGES.notSetUp)
    }
  }

  private keysOf(provider: AuthProvider): ProviderKeys | null {
    const clientId = this.setting(KEY_NAMES[provider].clientId)
    const clientSecret = this.setting(KEY_NAMES[provider].clientSecret)
    return clientId && clientSecret ? { clientId, clientSecret } : null
  }

  private secret(): string {
    const secret = this.setting('SESSION_SECRET')
    if (!secret) throw new Error('SESSION_SECRET is not set.')
    return secret
  }

  /** A value from backend/.env; an empty one counts as not set. */
  private setting(name: string): string | undefined {
    return this.config.get<string>(name)?.trim() || undefined
  }
}
