import { QueryFailedError } from 'typeorm'

/** PostgreSQL's code for "this value must be unique and another row already has it". */
const UNIQUE_VIOLATION = '23505'

/** True when `error` is PostgreSQL refusing a row because of a unique index. */
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false
  // `driverError` is the error as the PostgreSQL driver raised it; that is where the code is.
  const driverError: { code?: string } = error.driverError
  return driverError.code === UNIQUE_VIOLATION
}
