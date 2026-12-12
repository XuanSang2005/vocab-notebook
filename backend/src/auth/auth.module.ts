import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { OAuthClient } from './oauth-client'
import { SessionGuard } from './session.guard'
import { User } from './user.entity'

/**
 * Signing in with Google, Facebook or an email and a password: the routes, the logic and
 * access to the `users` table. The keys it needs are in backend/.env (see .env.example).
 *
 * It also guards the whole app: SessionGuard answers 401 on every route that is not marked
 * @Public() unless the person is signed in.
 */
@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [AuthController],
  providers: [AuthService, OAuthClient, { provide: APP_GUARD, useClass: SessionGuard }],
})
export class AuthModule {}
