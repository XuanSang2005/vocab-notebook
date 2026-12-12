import { randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from 'node:crypto'

/**
 * Passwords are never stored, only a scrypt hash of them with a random salt:
 * `scrypt$<N>$<salt>$<hash>`, salt and hash in base64url. N is stored with the hash, so the
 * cost can be raised later without breaking the passwords hashed before.
 *
 * scrypt is built into Node, so no extra package is needed.
 */

/** CPU and memory cost. 2^15 with r = 8 takes 32 MiB and a few tens of milliseconds. */
const COST = 2 ** 15
const BLOCK_SIZE = 8
const PARALLELIZATION = 1
const SALT_BYTES = 16
const KEY_BYTES = 32
/** Node refuses more than 32 MiB unless told otherwise; 2^15 needs exactly that, plus a little. */
const MAX_MEMORY = 64 * 1024 * 1024

function derive(password: string, salt: Buffer, cost: number, length: number): Promise<Buffer> {
  const options: ScryptOptions = {
    N: cost,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
    maxmem: MAX_MEMORY,
  }
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFC'), salt, length, options, (error, key) =>
      error ? reject(error) : resolve(key),
    )
  })
}

/** The text to store in `users.password_hash` for `password`. Different every time (salt). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const key = await derive(password, salt, COST, KEY_BYTES)
  return `scrypt$${COST}$${salt.toString('base64url')}$${key.toString('base64url')}`
}

/**
 * True when `password` is the one `stored` was made from. False for a wrong password and for
 * a stored value that is not a hash this file made. Compared in constant time.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== 'scrypt' || !/^\d+$/.test(parts[1])) return false
  const cost = Number(parts[1])
  // Only powers of two up to 2^20 are valid costs; anything else was not made here.
  if (cost < 2 || cost > 2 ** 20 || (cost & (cost - 1)) !== 0) return false

  const salt = Buffer.from(parts[2], 'base64url')
  const expected = Buffer.from(parts[3], 'base64url')
  if (salt.length === 0 || expected.length === 0) return false

  const key = await derive(password, salt, cost, expected.length)
  return timingSafeEqual(key, expected)
}

/**
 * A hash of a password nobody knows. Checking a password against it takes as long as a real
 * check, so signing in with an unknown email takes as long as with a wrong password, and the
 * time does not tell which emails have an account.
 */
let decoy: Promise<string> | null = null
export function decoyHash(): Promise<string> {
  decoy ??= hashPassword(randomBytes(32).toString('hex'))
  return decoy
}
