import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { SESSION_COOKIE } from './auth.rules'
import { AuthService } from './auth.service'
import { readCookie } from './cookies'
import { IS_PUBLIC, SIGNED_OUT_MESSAGE, type SignedInRequest } from './session.decorators'

/**
 * Lets a request through only when the session cookie says who sent it, and answers 401
 * otherwise. It guards every route of the app (APP_GUARD in auth.module.ts); a route marked
 * @Public() is open to anyone. The user it finds is what @CurrentUser() gives the route.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    const request = context.switchToHttp().getRequest<SignedInRequest>()
    const user = await this.auth.userOfSession(readCookie(request, SESSION_COOKIE))
    if (!user) throw new UnauthorizedException(SIGNED_OUT_MESSAGE)
    request.user = user
    return true
  }
}
