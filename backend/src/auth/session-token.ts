import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * The value of the session cookie: who is signed in and until when, with a signature that
 * only this server can make (it needs SESSION_SECRET). Nothing is stored on the server, so a
 * session survives a restart; changing SESSION_SECRET signs everyone out.
 *
 * The token is `<user id>.<expiry in ms>.<signature>`.
 */

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

/** A token saying that `userId` is signed in until `expiresAt` (milliseconds since 1970). */
export function createSessionToken(userId: string, expiresAt: number, secret: string): string {
  const payload = `${userId}.${expiresAt}`
  return `${payload}.${sign(payload, secret)}`
}

/**
 * The user id inside a token, or null when the token is missing, was not signed with
 * `secret` (someone made it up or changed it), or has expired.
 */
export function readSessionToken(
  token: string | undefined,
  secret: string,
  now: number = Date.now(),
): string | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [userId, expiresAt, signature] = parts

  // Compared in constant time, so the time it takes says nothing about the right signature.
  const given = Buffer.from(signature)
  const expected = Buffer.from(sign(`${userId}.${expiresAt}`, secret))
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null

  // Only now is the expiry trusted: the signature covers it.
  if (!/^\d+$/.test(expiresAt) || Number(expiresAt) <= now) return null
  return userId
}
