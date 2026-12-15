import { Body, Controller, Delete, Get, HttpCode, Put } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { EndpointDto, SubscriptionDto } from './dto/subscription.dto'
import { RemindersService } from './reminders.service'

/**
 * The HTTP routes for review reminders (Web Push). Bodies are checked against the DTO classes
 * by the ValidationPipe (see validation/validation.options.ts) before these methods run.
 * Every route works on the signed-in user's own subscriptions only.
 */
@Controller('reminders')
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  /**
   * GET /api/reminders/key: `{ publicKey }`, the server's VAPID public key the browser
   * subscribes with, or null when reminders are not set up on this server.
   */
  @Get('key')
  key(): { publicKey: string | null } {
    return { publicKey: this.reminders.publicKey() }
  }

  /**
   * PUT /api/reminders/subscription `{ endpoint, keys: { p256dh, auth } }`: turns reminders
   * on for this browser. 204; 503 when reminders are not set up on this server.
   */
  @Put('subscription')
  @HttpCode(204)
  subscribe(@CurrentUser() user: User, @Body() body: SubscriptionDto): Promise<void> {
    return this.reminders.subscribe(user.id, body)
  }

  /** DELETE /api/reminders/subscription `{ endpoint }`: turns them off for this browser. 204. */
  @Delete('subscription')
  @HttpCode(204)
  unsubscribe(@CurrentUser() user: User, @Body() body: EndpointDto): Promise<void> {
    return this.reminders.unsubscribe(user.id, body.endpoint)
  }
}
