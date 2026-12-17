/**
 * The database the integration tests use: TEST_DATABASE_URL, never DATABASE_URL, so a run can
 * never reach the development database by accident. Undefined when it is not set; the tests
 * are then skipped.
 */
export const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim() || undefined

/**
 * Throws unless the database's name contains "test". Every run wipes the whole database, so
 * this is the last guard against pointing it at one that holds real words.
 */
export function assertIsTestDatabase(url: string): void {
  const name = decodeURIComponent(new URL(url).pathname.slice(1))
  if (!/test/i.test(name)) {
    throw new Error(
      `TEST_DATABASE_URL names the database "${name}". The integration tests wipe it, so its ` +
        'name must contain "test", for example vocab_notebook_test.',
    )
  }
}
