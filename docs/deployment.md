# Deployment

Inkling ships as one Docker image. The backend answers `/api` and serves the built frontend
for every other address, so one process on one port is the whole app; PostgreSQL runs next to
it.

## Why one image

For one person running one server, a single container is the simplest thing that works:

- **One address, as in development.** The browser gets the pages and `/api` from the same
  origin, so the session cookie, the Google and Facebook redirects and the service worker
  behave exactly as they do behind the Vite proxy. No CORS, no second server to configure.
- **One thing to build, start and update.** A separate nginx or Caddy image would only add a
  second container and its config, for a few static files the backend serves just as well.

Put a reverse proxy in front only for HTTPS (see below); it needs no knowledge of the app.

## Run it with Docker Compose

`docker-compose.yml` starts PostgreSQL 17 (data in the `db-data` volume, with a health check)
and the app, which waits until the database is ready.

```sh
cp backend/.env.example .env     # then fill in SESSION_SECRET, APP_URL and any keys
docker compose up -d --build     # http://localhost:8080
docker compose logs -f app       # migrations, then "Nest application successfully started"
```

- **Settings** come from `.env` next to `docker-compose.yml` (not `backend/.env`); the table
  below lists every variable. `DATABASE_URL` and `PORT` in that file are ignored: compose
  points the app at its own database and port. Without a `.env` the app still starts, but
  sign-in, Penny and reminders say they are not set up.
- **Ports:** the app is published on `APP_PORT` (8080 by default); the database is not
  published at all.
- **The database password** is `POSTGRES_PASSWORD` (default `inkling`). Set it before the
  first start: PostgreSQL keeps the password it was created with. Use letters and digits
  only, since it is written into a URL.
- **Update:** `git pull`, then `docker compose up -d --build`. Pending migrations run on start.
- **Back up:** `docker compose exec db pg_dump -U inkling inkling > inkling.sql`.
- **Stop:** `docker compose down` keeps the data; `docker compose down -v` deletes it too.

The keys can be made with the usual scripts, which write them into `backend/.env`; copy the
lines into `.env` afterwards:

```sh
npm run vapid-keys -- mailto:you@example.com    # VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
npm run set-key -- .env                          # ANTHROPIC_API_KEY, written straight into .env
openssl rand -hex 32                             # a SESSION_SECRET
```

## The image

`Dockerfile` builds in three stages:

1. **manifests:** only `package-lock.json` and every `package.json` (the root's and each
   workspace's, found with `find`, so a new workspace needs no change), so the dependency
   layers are rebuilt only when one of them changes.
2. **build:** `npm ci`, then `npm run build`, which builds every workspace
   (`frontend/dist`, `backend/dist`).
3. **runtime:** `node:24-alpine` with the backend's production dependencies only, the two
   builds, and `tini` (so `docker stop` reaches Node at once). It runs as the image's
   unprivileged `node` user, with `NODE_ENV=production`, `PORT=3000` and
   `FRONTEND_DIR=/app/frontend/dist`. A `HEALTHCHECK` calls `/api/health`, which also checks
   the database.

To run the image without compose, give it a database and the settings yourself:

```sh
docker build -t inkling .
docker run -d --name inkling -p 8080:3000 --env-file .env \
  -e DATABASE_URL=postgres://user:password@db-host:5432/inkling inkling
```

### How the frontend is served

`backend/src/frontend/serve-frontend.ts`, active only when `FRONTEND_DIR` is set:

| Request                                     | Answer                                     | `Cache-Control`                       |
| ------------------------------------------- | ------------------------------------------ | ------------------------------------- |
| `/assets/…` (file names carry a hash)       | The file                                   | `public, max-age=31536000, immutable` |
| `/sw.js`, `/index.html`, manifest, icons    | The file                                   | `no-cache` (asked again every time)   |
| A page: `/`, `/app/topics/42`, `/login`     | `index.html`, which draws the right screen | `no-cache`                            |
| `/api/…`, also unknown ones                 | The API; an unknown address is a JSON 404  | (the API's own)                       |
| A missing file (`/favicon.ico`, `/x/a.png`) | 404                                        |                                       |

`sw.js` must never be kept by the browser or a proxy: its content changes with every build,
and that change is how browsers learn there is a new version (see
[pwa-and-reminders.md](pwa-and-reminders.md)). `no-cache` still lets the browser keep a copy,
but it checks with the server first and gets a cheap 304 when nothing changed.

### Migrations

`docker/entrypoint.sh` applies pending migrations (`typeorm migration:run` on the built
`dist/database/data-source.js`) and only then starts the backend; if a migration fails, the
container stops and the app does not start on a half-changed database. Running them on start
is the simplest choice for one copy of the app. Several copies can run (review reminders take a
database lock, so only one sends at a time), but then run the migrations once, on their own.

To run them as a separate step instead, for example before starting several copies:

```sh
docker compose run --rm app true     # applies migrations, then runs `true` instead of the app
```

and start the app with `RUN_MIGRATIONS=false`. Writing migrations is described in
[database.md](database.md).

## Environment variables

Every variable the backend reads. In development they go in `backend/.env`; with compose in
`.env` next to `docker-compose.yml`. `backend/.env.example` has them all, with comments.

| Variable                      | Needed for                                        | Notes                                                                                                                            |
| ----------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | Everything                                        | `postgres://user:password@host:5432/db`. Set by compose.                                                                         |
| `PORT`                        | Everything                                        | Where the backend listens. Default 3000; the image sets 3000.                                                                    |
| `SESSION_SECRET`              | Every way of signing in                           | A long random text (`openssl rand -hex 32`). Changing it signs everyone out. Without it, no way of signing in works.             |
| `APP_URL`                     | Production                                        | The address people open the app at, e.g. `https://vocab.example`, no slash at the end. See below.                                |
| `GOOGLE_CLIENT_ID`            | Sign in with Google                               | With `GOOGLE_CLIENT_SECRET`. See [auth.md](auth.md).                                                                             |
| `GOOGLE_CLIENT_SECRET`        | Sign in with Google                               |                                                                                                                                  |
| `FACEBOOK_APP_ID`             | Sign in with Facebook                             | With `FACEBOOK_APP_SECRET`.                                                                                                      |
| `FACEBOOK_APP_SECRET`         | Sign in with Facebook                             |                                                                                                                                  |
| `ANTHROPIC_API_KEY`           | Penny (chat, stories, talk, grading, suggestions) | Without it Penny is unavailable, and reviews use the app's own questions.                                                        |
| `VAPID_PUBLIC_KEY`            | Review reminders                                  | With `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`, from `npm run vapid-keys`. Keep them: new keys stop everyone's reminders.          |
| `VAPID_PRIVATE_KEY`           | Review reminders                                  |                                                                                                                                  |
| `VAPID_SUBJECT`               | Review reminders                                  | A `mailto:` or `https:` address where push services can reach whoever runs the app.                                              |
| `TZ`                          | Review reminders                                  | The server's time zone, which sets the quiet hours (22:00 to 08:00). The image uses UTC unless told, e.g. `TZ=Asia/Ho_Chi_Minh`. |
| `API_DOCS`                    | API docs at `/api/docs`                           | `true` or `false`. Unset: on, except when `NODE_ENV=production`.                                                                 |
| `NODE_ENV`                    |                                                   | `production` in the image: turns the API docs off and writes the logs as JSON lines.                                             |
| `LOG_LEVEL`                   | Logs                                              | `fatal`, `error`, `warn`, `info` (default), `debug`, `trace` or `silent`.                                                        |
| `TRUST_PROXY`                 | Behind a reverse proxy                            | How many proxies to trust, e.g. `1` (or `true`, or addresses such as `loopback`). Off by default. See below.                     |
| `RATE_LIMIT_PER_MINUTE`       | Rate limits                                       | Requests a minute from one address to any one route. Default 300.                                                                |
| `SIGN_IN_TRIES_PER_MINUTE`    | Rate limits                                       | Password tries a minute from one address, sign-in and sign-up together. Default 10.                                              |
| `AI_MODEL`                    | Penny                                             | The Claude model for every feature. Default `claude-haiku-5-5`.                                                                  |
| `AI_DAILY_CALL_LIMIT`         | Penny                                             | AI calls one person may make a day. Default 200; `0` means no limit. See [review-and-penny.md](review-and-penny.md).             |
| `FRONTEND_DIR`                | Serving the built frontend                        | Set by the image to `/app/frontend/dist`. Leave it out in development, where Vite serves the frontend.                           |
| `RUN_MIGRATIONS`              | The image only                                    | `false` skips the migrations on start (`docker/entrypoint.sh`).                                                                  |
| `APP_PORT` (compose)          | `docker-compose.yml` only                         | The port on this machine the app is published on. Default 8080.                                                                  |
| `POSTGRES_PASSWORD` (compose) | `docker-compose.yml` only                         | The database password, used for both the `db` service and the app's `DATABASE_URL`. Default `inkling`.                           |

## HTTPS and a reverse proxy

The installable app, its service worker and review reminders work only over HTTPS (or on
`localhost`), so a public server needs HTTPS. The simplest way is a reverse proxy on the same
machine that gets the certificate and forwards everything to the app, for example
[Caddy](https://caddyserver.com) with this `Caddyfile`:

```
vocab.example {
    reverse_proxy localhost:8080
}
```

nginx works as well; it must pass the `Host` header on and allow request bodies of up to
5 MB (an import of many words; `JSON_BODY_LIMIT` in `backend/src/validation/`). Then:

- **Set `APP_URL`** to the public address, `https://vocab.example`. The backend builds the
  Google and Facebook redirects from it, and marks the cookies `Secure` when it starts with
  `https://`. Without it the backend would use the address the request came to, which behind a
  proxy is plain `http`.
- **Set `TRUST_PROXY=1`** (or the number of proxies in front of the app). Then the app reads
  the visitor's address and the protocol from the proxy's `X-Forwarded-*` headers: the rate
  limits count each visitor on their own, and cookies are `Secure` over HTTPS. Do not set it
  when the app can be reached without the proxy, or anyone could fake their address.
- **Publish the app only to the proxy**, for example `APP_PORT=127.0.0.1:8080`, so nobody
  reaches it around HTTPS.
- **Do not cache `/api`** in the proxy, and pass `Cache-Control` from the app through as it is
  (both are the default in Caddy and nginx).

## Logs, health and stopping

- **Logs** come from pino: JSON lines when `NODE_ENV=production` (as in the image), readable
  lines otherwise, at the level `LOG_LEVEL` sets. Every request gets a request id, sent back in
  the `X-Request-Id` header (a proxy's id is reused) and written as `reqId` on every line of
  that request: ask for it when someone reports a problem. Cookies, authorization headers and
  passwords are never logged, and health checks are not logged at all.
- **Health:** `GET /api/health` answers 200 `{"status":"ok","database":"up"}`, or 503
  `{"status":"error","database":"down"}` when the database does not answer within 2 seconds.
  The image's `HEALTHCHECK` uses it; use it for any other probe too.
- **Stopping:** on SIGTERM the backend stops the reminder job, lets the run in progress finish
  the person it is on, then closes the HTTP server and the database connections. A stop grace
  period of a few seconds is enough.

## Google and Facebook redirect URIs

Register the public address followed by each provider's callback (see [auth.md](auth.md) for
where):

```
https://vocab.example/api/auth/google/callback
https://vocab.example/api/auth/facebook/callback
```

It must match `APP_URL` exactly. For the compose setup on this machine, without `APP_URL`, it
is `http://localhost:8080/api/auth/google/callback` (with your `APP_PORT`).
