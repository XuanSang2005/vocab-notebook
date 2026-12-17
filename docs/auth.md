# Signing in

Every notebook belongs to one person. The pages under `/app` need a signed-in person and send
anyone else to `/login?next=<the page>`, which brings them back there afterwards; only the
library (`/app/library`) is open to everyone. On the server, every route answers 401 to a
signed-out person unless it is marked `@Public()` (health, sign-in, library), and each person
only ever sees their own words and topics: someone else's is a 404.

There are three ways in, and all three end with the same session cookie:

- **Email and password.** "Create an account" on the sign-in page (`POST /api/auth/sign-up`),
  then "Sign in" (`POST /api/auth/sign-in`). Only a salted scrypt hash of the password is kept
  (`users.password_hash`). This needs only `SESSION_SECRET` (step 1 below). One address (IP) may
  try a password 10 times a minute, sign-in and sign-up counted together
  (`SIGN_IN_TRIES_PER_MINUTE`); after that the page says "Too many sign-in tries. Please wait a
  minute and try again." There is no way to reset a forgotten password yet.
- **Google** and **Facebook** (OAuth 2): the backend sends the browser to the provider, gets
  the person's name, email and picture back, keeps them in the `users` table and sets the
  session cookie. Each provider works once its two keys are in `backend/.env`; without them its
  button says that it is not set up.

A Google, a Facebook and an email account with the same email are three different people.

The words and topics written before there were accounts belong to nobody. The **first** person
to sign in on a server (in any way) gets all of them; until then nobody sees them.

Signing out from the profile menu always lands on the plain sign-in page (`/login`). Only a
sign-in that ran out (a 401 from the server) brings the person back to the page they were on
afterwards (`/login?next=…`).

## Sign in with Google and Facebook

1. `SESSION_SECRET`: a long random text that signs the session cookie
   (`openssl rand -hex 32`). Changing it signs everyone out.
2. **Google:** in [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
   create an _OAuth client ID_ of type _Web application_. Add the redirect URI below, then copy
   the client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
3. **Facebook:** at [developers.facebook.com](https://developers.facebook.com/apps) create an
   app with the _Facebook Login_ product. Add the redirect URI below under _Valid OAuth Redirect
   URIs_, then copy the app ID and secret into `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET`.
4. Restart the backend.

The redirect URI is the address you open the app at, followed by the provider's callback:

```
http://localhost:5173/api/auth/google/callback
http://localhost:5173/api/auth/facebook/callback
```

It must match exactly, port included. In development the backend takes the address from the
request, so any port works as long as it is the one registered. On a real server set
`APP_URL` (for example `https://vocab.example`) and register that address instead.

For a server behind HTTPS, and the Docker setup, see [deployment.md](deployment.md).

## Security headers and rate limits

The code is in `backend/src/security/`.

- **Rate limits** (`rate-limit.ts`, `@nestjs/throttler`): one address may call any one route
  300 times a minute (`RATE_LIMIT_PER_MINUTE`), and try a password 10 times a minute
  (`SIGN_IN_TRIES_PER_MINUTE`; routes marked `@CountsAsSignInTry()` share that count). A
  request over a limit gets 429 with a `Retry-After` header and a message the page shows as it
  is. The counts are kept in memory: they start again when the server restarts, and each copy
  of the backend counts on its own. A limit that is not a whole number above 0 stops the
  server at start, so a typo cannot turn a limit off.
- **Security headers** (`http-security.ts`, helmet): the API's answers get a
  Content-Security-Policy that allows nothing (`default-src 'none'`), HSTS for 180 days,
  `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`. When the backend serves the built
  frontend, its files get the app's own policy instead (`APP_PAGE_CSP`: scripts, styles, fonts
  and requests only from the app's address; pictures also from any `https:` address, for the
  Google and Facebook profile pictures). The API docs page gets one that lets Swagger UI run.
- **Behind a reverse proxy** set `TRUST_PROXY` (see [deployment.md](deployment.md)), or every
  visitor seems to come from the proxy and they all share one rate limit.
- **In development** every request comes through the Vite proxy, so they all count against one
  address. The limits are high enough for one person.
