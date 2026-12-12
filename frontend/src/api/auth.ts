/** What the sign-in form collects. */
export interface Credentials {
  email: string
  password: string
}

/**
 * Signs the user in.
 *
 * NOT REAL YET: the backend has no accounts, and the notebook at /app is open to everyone.
 * Until that exists this accepts any email and password after a short pause, so the sign-in
 * page can be seen working. When the backend can check them, replace the body with the real
 * request (for example POST /api/auth/login) and reject with an `ApiError` whose message can
 * be shown to the user ("Wrong email or password.").
 */
export async function signIn(credentials: Credentials): Promise<void> {
  void credentials
  await new Promise((resolve) => setTimeout(resolve, 600))
}
