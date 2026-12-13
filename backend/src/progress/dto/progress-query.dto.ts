import { IsOptional, IsTimeZone, MaxLength } from 'class-validator'
import { PROGRESS_LIMITS, PROGRESS_MESSAGES } from '../progress.rules'

/**
 * The query of every progress route: `?tz=<IANA time zone>`, the browser's own time zone
 * (`Intl.DateTimeFormat().resolvedOptions().timeZone`), for example `Europe/Paris`. It decides
 * where each day starts and ends. Left out, the server's local time zone is used.
 *
 * How to read a field: the rules below it are checked from the bottom one up, and only the
 * first that fails is reported.
 */
export class ProgressQueryDto {
  @IsTimeZone({ message: PROGRESS_MESSAGES.timeZoneUnknown })
  @MaxLength(PROGRESS_LIMITS.timeZoneMax, { message: PROGRESS_MESSAGES.timeZoneUnknown })
  @IsOptional()
  tz?: string
}
