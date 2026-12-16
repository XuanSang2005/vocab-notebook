import { Type } from 'class-transformer'
import {
  IsDefined,
  IsNotEmpty,
  IsObject,
  IsString,
  IsUrl,
  ValidateBy,
  ValidateNested,
} from 'class-validator'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { isPushServiceUrl, REMINDER_LIMITS, REMINDER_MESSAGES } from '../reminders.rules'

/*
 * How to read a field: the rules below it are checked from the bottom one up, and only the
 * first that fails is reported.
 */

/**
 * Only https push service addresses: the server sends a request to whatever address is
 * stored here, so a plain-http or internal address is refused.
 */
const PUSH_SERVICE_URL = { protocols: ['https'], require_protocol: true, require_tld: true }

/** Only the browsers' own push services (see `isPushServiceUrl`). */
function IsPushService() {
  return ValidateBy({
    name: 'isPushService',
    validator: {
      validate: (value) => typeof value === 'string' && isPushServiceUrl(value),
      defaultMessage: () => REMINDER_MESSAGES.endpointNotPushService,
    },
  })
}

/** The keys of a browser's push subscription (`subscription.toJSON().keys`). */
export class SubscriptionKeysDto {
  @MaxCharacters(REMINDER_LIMITS.p256dhMax, { message: REMINDER_MESSAGES.keyTooLong })
  @IsNotEmpty({ message: REMINDER_MESSAGES.keysMissing })
  @IsString({ message: REMINDER_MESSAGES.keysMissing })
  @IsDefined({ message: REMINDER_MESSAGES.keysMissing })
  p256dh: string

  @MaxCharacters(REMINDER_LIMITS.authMax, { message: REMINDER_MESSAGES.keyTooLong })
  @IsNotEmpty({ message: REMINDER_MESSAGES.keysMissing })
  @IsString({ message: REMINDER_MESSAGES.keysMissing })
  @IsDefined({ message: REMINDER_MESSAGES.keysMissing })
  auth: string
}

/** Names one browser's subscription: the body of DELETE /api/reminders/subscription. */
export class EndpointDto {
  @IsPushService()
  @IsUrl(PUSH_SERVICE_URL, { message: REMINDER_MESSAGES.endpointNotUrl })
  @MaxCharacters(REMINDER_LIMITS.endpointMax, { message: REMINDER_MESSAGES.endpointTooLong })
  @IsString({ message: REMINDER_MESSAGES.endpointNotUrl })
  @IsDefined({ message: REMINDER_MESSAGES.endpointNotUrl })
  endpoint: string
}

/**
 * A browser's push subscription, as PushManager gives it, without `expirationTime` (which
 * browsers leave null): the body of PUT /api/reminders/subscription.
 */
export class SubscriptionDto extends EndpointDto {
  @ValidateNested({ message: REMINDER_MESSAGES.keysMissing })
  @Type(() => SubscriptionKeysDto)
  @IsObject({ message: REMINDER_MESSAGES.keysMissing })
  @IsDefined({ message: REMINDER_MESSAGES.keysMissing })
  keys: SubscriptionKeysDto
}
