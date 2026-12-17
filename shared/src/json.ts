/**
 * The server builds its answers with real `Date`s and JSON.stringify turns them into ISO 8601
 * strings on the way out. The types in this package describe the JSON, so the backend derives
 * its own types from them with `WithDates` instead of writing each one a second time.
 */

/**
 * `T` as the server holds it before it is sent: the fields named by `K`, ISO 8601 strings in
 * the JSON, are `Date`s (`string | null` becomes `Date | null`).
 */
export type WithDates<T, K extends keyof T> = Omit<T, K> & {
  [P in K]: Exclude<T[P], string> | Date
}

/**
 * What JSON.stringify makes of a value of type `T`: whatever has a `toJSON` (a `Date`, an
 * entity that leaves a field out) becomes what that returns, and methods are dropped. The
 * backend uses it to check, when it type-checks, that what it sends matches these types.
 */
export type Json<T> = T extends { toJSON(): infer R }
  ? Json<R>
  : T extends readonly unknown[]
    ? { [K in keyof T]: Json<T[K]> }
    : T extends object
      ? { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: Json<T[K]> }
      : T
