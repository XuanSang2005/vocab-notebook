# Inkling

A web app for noting down every new vocabulary word: its meaning, an example, and tags.

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** NestJS, TypeScript, TypeORM
- **Database:** PostgreSQL
- **Tests:** Vitest (Testing Library on the frontend, Supertest on the backend)

## Getting started

Requires Node 24 or newer (see `.nvmrc`) and a running PostgreSQL 13 or newer.

```sh
npm install

# Create the database and tell the backend where it is
createdb vocab_notebook
cp backend/.env.example backend/.env    # then edit DATABASE_URL to match your PostgreSQL

npm run migration:run                   # create/update the tables
npm run dev
```

`npm run dev` starts both servers (and a watcher that rebuilds `shared/`, the code both use):

- Frontend at http://localhost:5173 (landing page; your words are at http://localhost:5173/app)
- Backend at http://localhost:3000 (try http://localhost:3000/api/health)

The frontend calls the backend through `/api/...`; in development Vite forwards those requests
to the backend, so no CORS setup is needed.

To run the whole app in Docker instead (PostgreSQL included), with Docker Compose:

```sh
cp backend/.env.example .env     # then fill in SESSION_SECRET and any keys
docker compose up -d --build     # http://localhost:8080
```

See [docs/deployment.md](docs/deployment.md) for the settings, HTTPS and updates.

## Scripts

Run these from the repo root.

| Command                 | What it does                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev`           | Start frontend and backend together                                                        |
| `npm run dev:frontend`  | Start only the frontend                                                                    |
| `npm run dev:backend`   | Start only the backend                                                                     |
| `npm run build`         | Build `shared`, then the frontend into `frontend/dist` and the backend into `backend/dist` |
| `npm run test`          | Run the shared, frontend and backend tests once                                            |
| `npm run test:coverage` | The same tests, with coverage reports                                                      |
| `npm run test:e2e`      | Playwright end-to-end tests (needs a test database, see docs/testing.md)                   |
| `npm run lint`          | Lint with oxlint                                                                           |
| `npm run format`        | Format all files with Prettier                                                             |
| `npm run check`         | Typecheck + lint + format check + tests (CI runs this)                                     |
| `npm run migration:run` | Apply pending database migrations                                                          |
| `npm run set-key`       | Ask for the AI key (hidden) and save it in `backend/.env`                                  |
| `npm run vapid-keys`    | Make the key pair for review reminders and save it in `backend/.env`                       |
| `npm run make-icons`    | Draw the app icons from `frontend/public/favicon.svg` (needs Google Chrome)                |

To add a package, name the side it belongs to: `npm install <package> -w frontend` or
`-w backend`.

## Documentation

- [Architecture](docs/architecture.md): how the pieces fit, the project structure, where to
  fix a bug, conventions
- [Signing in](docs/auth.md): email and password, Google and Facebook, `SESSION_SECRET`, rate
  limits and security headers
- [Installable app and review reminders](docs/pwa-and-reminders.md): manifest, service
  worker, offline, push notifications
- [Import and export](docs/import-export.md): Quizlet and CSV import, Anki and CSV export
- [Review and Penny](docs/review-and-penny.md): words you mix up, stories, key words, hints,
  Penny's questions, Talk with Penny, Penny's model, costs and daily limit
- [Database](docs/database.md): migrations
- [Testing](docs/testing.md): unit, integration and end-to-end tests, the schema check, the
  pre-commit hook
- [Deployment](docs/deployment.md): Docker, environment variables, HTTPS and proxies, logs and
  health, OAuth redirect URIs
- API docs: http://localhost:3000/api/docs while the backend runs in development
- [CLAUDE.md](CLAUDE.md): notes for coding agents
