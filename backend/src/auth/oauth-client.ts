import type { AuthProvider } from '@inkling/shared'
import { Injectable } from '@nestjs/common'

/** What this app registered with a provider: backend/.env holds both values. */
export interface ProviderKeys {
  clientId: string
  clientSecret: string
}

/** Who the provider says has signed in. */
export interface ProviderProfile {
  /** The provider's own id for the person. */
  id: string
  name: string
  email: string | null
  avatarUrl: string | null
}

/** Where the person is sent to sign in, and what is asked for: their name, email and picture. */
const AUTHORIZE: Record<AuthProvider, { url: string; scope: string }> = {
  google: { url: 'https://accounts.google.com/o/oauth2/v2/auth', scope: 'openid email profile' },
  facebook: { url: 'https://www.facebook.com/dialog/oauth', scope: 'email,public_profile' },
}

/** How long to wait for a provider before giving up, in milliseconds. */
const TIMEOUT = 10_000

/**
 * The address at the provider where the person signs in. They come back to `redirectUri`
 * with a `code` and the same `state`.
 */
export function authorizeUrl(
  provider: AuthProvider,
  clientId: string,
  redirectUri: string,
  state: string,
): string {
  const { url, scope } = AUTHORIZE[provider]
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope,
    state,
  })
  return `${url}?${params}`
}

/**
 * Talks to Google and Facebook over HTTPS: trades the `code` a person comes back with for
 * their profile. This is the standard OAuth 2 "authorization code" exchange; the client
 * secret is sent from here, the server, and never reaches the browser.
 *
 * The specs replace this class with a fake, so they never call the real providers.
 */
@Injectable()
export class OAuthClient {
  /** Rejects when the provider refuses the code or cannot be reached. */
  fetchProfile(
    provider: AuthProvider,
    keys: ProviderKeys,
    code: string,
    redirectUri: string,
  ): Promise<ProviderProfile> {
    return provider === 'google'
      ? this.fetchGoogleProfile(keys, code, redirectUri)
      : this.fetchFacebookProfile(keys, code, redirectUri)
  }

  private async fetchGoogleProfile(
    keys: ProviderKeys,
    code: string,
    redirectUri: string,
  ): Promise<ProviderProfile> {
    const token = await getJson('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        code,
        client_id: keys.clientId,
        client_secret: keys.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })
    const profile = await getJson('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${text(token.access_token)}` },
    })
    return {
      id: text(profile.sub),
      name: text(profile.name),
      email: text(profile.email) || null,
      avatarUrl: text(profile.picture) || null,
    }
  }

  private async fetchFacebookProfile(
    keys: ProviderKeys,
    code: string,
    redirectUri: string,
  ): Promise<ProviderProfile> {
    const tokenUrl = new URL('https://graph.facebook.com/oauth/access_token')
    tokenUrl.search = new URLSearchParams({
      code,
      client_id: keys.clientId,
      client_secret: keys.clientSecret,
      redirect_uri: redirectUri,
    }).toString()
    const token = await getJson(tokenUrl)

    const profileUrl = new URL('https://graph.facebook.com/me')
    profileUrl.search = new URLSearchParams({
      fields: 'id,name,email,picture.width(200).height(200)',
      access_token: text(token.access_token),
    }).toString()
    const profile = await getJson(profileUrl)

    // { picture: { data: { url, is_silhouette } } }; the grey silhouette is no picture at all.
    const picture = (profile.picture as { data?: Record<string, unknown> } | undefined)?.data
    return {
      id: text(profile.id),
      name: text(profile.name),
      email: text(profile.email) || null,
      avatarUrl: picture && picture.is_silhouette !== true ? text(picture.url) || null : null,
    }
  }
}

/** The JSON object a provider answers with. Rejects for an error status or a slow answer. */
async function getJson(url: string | URL, init?: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) })
  // The body of a refusal can repeat the code or the keys, so only the status is reported.
  if (!response.ok) throw new Error(`The provider answered ${response.status}.`)
  return (await response.json()) as Record<string, unknown>
}

/** A field of a provider's answer as text; anything that is not text counts as missing. */
function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}
