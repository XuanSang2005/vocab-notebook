import { PASSWORD_LIMITS, USER_LIMITS } from '@inkling/shared'
import { Transform } from 'class-transformer'
import { IsDefined, IsEmail, IsNotEmpty, IsString } from 'class-validator'
import { trimText } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { AUTH_MESSAGES } from '../auth.rules'

/**
 * The body of POST /api/auth/sign-in.
 *
 * How to read a field: @Transform cleans the value up first. Then the rules below it are
 * checked from the bottom one up, and only the first that fails is reported. The password is
 * not checked for its length here: a wrong password gets the same answer however long it is.
 */
export class SignInDto {
  @Transform(({ value }) => trimText(value))
  @IsEmail({}, { message: AUTH_MESSAGES.emailInvalid })
  @MaxCharacters(USER_LIMITS.emailMax, { message: AUTH_MESSAGES.emailTooLong })
  @IsString({ message: AUTH_MESSAGES.emailInvalid })
  @IsDefined({ message: AUTH_MESSAGES.emailRequired })
  email: string

  /** Taken as it was typed: spaces count. */
  @MaxCharacters(PASSWORD_LIMITS.max, { message: AUTH_MESSAGES.passwordTooLong })
  @IsNotEmpty({ message: AUTH_MESSAGES.passwordRequired })
  @IsString({ message: AUTH_MESSAGES.passwordNotText })
  @IsDefined({ message: AUTH_MESSAGES.passwordRequired })
  password: string
}
