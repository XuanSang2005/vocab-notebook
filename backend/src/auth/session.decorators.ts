import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common'
import type { Request } from 'express'
import type { User } from './user.entity'

/** The message of every 401 a signed-out person gets. */
export const SIGNED_OUT_MESSAGE = 'Sign in to open your notebook.'

/** The metadata key @Public() sets; SessionGuard reads it. */
export const IS_PUBLIC = 'vocab-notebook:public'

/**
 * Marks a route, or every route of a controller, as open to people who are not signed in.
 * Every other route answers 401 to them (see session.guard.ts).
 */
export const Public = () => SetMetadata(IS_PUBLIC, true)

/** A request after SessionGuard has let it through: it knows who sent it. */
export interface SignedInRequest extends Request {
  user?: User
}

/**
 * The signed-in user of the request, as a route parameter:
 * `findAll(@CurrentUser() user: User)`. SessionGuard has already answered 401 when nobody is
 * signed in; this throws 401 too if it is used on a @Public() route by mistake.
 */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const user = context.switchToHttp().getRequest<SignedInRequest>().user
  if (!user) throw new UnauthorizedException(SIGNED_OUT_MESSAGE)
  return user
})
