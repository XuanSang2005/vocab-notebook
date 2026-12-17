import { PASSWORD_LIMITS, USER_LIMITS } from '@inkling/shared'
import { Transform } from 'class-transformer'
import { IsDefined, IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator'
import { trimText } from '../../validation/field-helpers'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { AUTH_MESSAGES } from '../auth.rules'

/**
 * The body of POST /api/auth/sign-up.
 *
 * How to read a field: @Transform cleans the value up first (trimming). Then the rules below
 * it are checked from the bottom one up, and only the first that fails is reported.
 */
export class SignUpDto {
  /** What the notebook calls the person, for example in the top bar. */
  @Transform(({ value }) => trimText(value))
  @MaxCharacters(USER_LIMITS.nameMax, { message: AUTH_MESSAGES.nameTooLong })
  @IsNotEmpty({ message: AUTH_MESSAGES.nameEmpty })
  @IsString({ message: AUTH_MESSAGES.nameNotText })
  @IsDefined({ message: AUTH_MESSAGES.nameRequired })
  name: string

  @Transform(({ value }) => trimText(value))
  @IsEmail({}, { message: AUTH_MESSAGES.emailInvalid })
  @MaxCharacters(USER_LIMITS.emailMax, { message: AUTH_MESSAGES.emailTooLong })
  @IsString({ message: AUTH_MESSAGES.emailInvalid })
  @IsDefined({ message: AUTH_MESSAGES.emailRequired })
  email: string

  /** Taken as it was typed: spaces count. */
  @MaxCharacters(PASSWORD_LIMITS.max, { message: AUTH_MESSAGES.passwordTooLong })
  @MinLength(PASSWORD_LIMITS.min, { message: AUTH_MESSAGES.passwordTooShort })
  @IsString({ message: AUTH_MESSAGES.passwordNotText })
  @IsDefined({ message: AUTH_MESSAGES.passwordRequired })
  password: string
}
