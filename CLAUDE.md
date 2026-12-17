# CLAUDE.md

Notes for coding agents working on Inkling, a vocabulary notebook. Read
[docs/architecture.md](docs/architecture.md) for the layout; the other files in `docs/`
describe each feature.

## Stack

- npm workspaces: `frontend/` (React 19, Vite, Tailwind CSS 4, React Router, a PWA with its
  own service worker), `backend/` (NestJS, TypeORM, PostgreSQL), `shared/` (`@inkling/shared`:
  API types, limits and pure rules both use) and `e2e/` (Playwright). Node 24 (`.nvmrc`).
- Frontend and backend never import from each other; they talk only over HTTP under `/api`.
  Anything both need goes in `shared/` (no React, NestJS or TypeORM there), never copied.
- TypeScript 7 in `shared` and `frontend`, 6 in `backend` (`nest build` needs the compiler API
  TypeScript 7 dropped). Backend scripts build `shared/dist` first; the frontend reads
  `shared/src` through an alias.
- Tests: Vitest everywhere; Testing Library and jsdom in the frontend, Supertest in the
  backend. Lint: oxlint. Format: Prettier.

## Commands

Run from the repo root unless noted.

| Command                                                                 | What it does                                                    |
| ----------------------------------------------------------------------- | --------------------------------------------------------------- |
| `npm run check`                                                         | Typecheck, lint, format check, all tests. Must pass (CI).       |
| `npm run build`                                                         | Builds both workspaces. Must pass (CI).                         |
| `npm run test -w frontend` / `npm run test -w backend`                  | One workspace's tests                                           |
| `npx vitest run src/words` (inside `backend/` or `frontend/`)           | Only some tests                                                 |
| `npm run format`                                                        | Prettier on everything, Markdown and YAML included              |
| `npm run migration:run`                                                 | Apply pending migrations (builds the backend first)             |
| `npm run migration:check -w backend`                                    | Fails when an entity changed without a migration                |
| `npm run test:integration -w backend` / `npm run test:e2e`              | Real-database tests; need `TEST_DATABASE_URL` (docs/testing.md) |
| `npm run migration:generate -w backend -- src/database/migrations/Name` | Write a migration from the entity changes                       |
| `npm install <pkg> -w frontend` (or `-w backend`)                       | Add a dependency to one side                                    |

## Conventions

- **Prettier:** no semicolons, single quotes, 100 columns, Tailwind classes sorted by
  `prettier-plugin-tailwindcss`. Run `npm run format` rather than formatting by hand.
- **Comments say why, in plain English,** as full sentences; exported functions, classes and
  DTO fields that are not obvious get a short doc comment. Match the tone of the code
  around you. Docs are written the same way: plain, concrete, no marketing.
- **Pure rules apart from I/O:** limits, grading, scheduling and checks of Penny's output
  live in `*.rules.ts` (backend) or small `.ts` modules (frontend), with a spec beside them.
  Controllers handle HTTP, services hold the logic and the database calls.
- **Request bodies are DTO classes** checked by class-validator. The global `ValidationPipe`
  (`backend/src/validation/validation.options.ts`) transforms, and rejects unknown fields
  with 400. Clean-up goes in `@Transform`; shared limits come from the resource's rules file.
  The `@nestjs/swagger` plugin documents DTOs from their types and comments; do not add
  `@ApiProperty` by hand.
- **Every route is private** (`SessionGuard`, 401) unless marked `@Public()`; get the user with
  `@CurrentUser()`. A person only ever sees their own rows: someone else's is a 404.
- **Tables change only through migrations** in `backend/src/database/migrations/`, generated
  or hand-written (most recent ones are hand-written: plain SQL, `up` and `down`, a comment).
  `synchronize` stays false. Entities are `*.entity.ts`.
- **One folder per page** in `frontend/src/pages/`, one folder per resource in
  `backend/src/`. Frontend imports keep the `.ts`/`.tsx` extension; backend imports do not.
- **Secrets only in `backend/.env`** (not committed). A new variable goes in
  `backend/.env.example` and in the table in [docs/deployment.md](docs/deployment.md).
- **Commits:** small, one imperative sentence as the subject ("Add …", "Let …", "Keep …").

## Tests

- Tests sit next to the code: `*.test.ts(x)` in the frontend, `*.spec.ts` in the backend.
- **Frontend tests never reach a server.** They replace the API module the component uses
  with `vi.mock('../../api/words.ts', …)` (keeping the real `ApiError` via `importOriginal`
  when the code checks `instanceof`), then set answers with `vi.mocked(wordsApi.get)`. The
  shared setup (`frontend/src/test/setup.ts`) switches Penny off by mocking `api/agent.ts`;
  a test about Penny mocks it itself.
- **Backend specs need no PostgreSQL.** `backend/src/testing/` has a `FakeDatabase` and
  `createTestApp()`, which starts the topics, words and library APIs signed in as a test user
  (`session.user = null` for a signed-out visitor). Specs have no `/api` prefix.
- `ReviewPage` tests can fail when the machine is busy; rerun once before investigating.
- **Real-database tests** (`backend/src/integration/`, `e2e/`) run in CI against PostgreSQL.
  Locally use a scratch database with "test" in its name; never `vocab_notebook`.
- **Every AI call goes through `AiService`** (`backend/src/agent/ai.service.ts`); specs fake
  the client with `fakeAiProviders` from `backend/src/testing/fake-ai.ts` and never call the
  real API.
- **Entity ids** are `@PrimaryGeneratedColumn('uuid')`, so `migration:check` stays clean.

## Local gotchas

- The developer's own servers run from the main checkout: Vite on **port 5199** (not 5173)
  and the backend on 3000. Do not start a second Vite there, and do not use those ports for
  experiments.
- **Never write demo data into the dev database** (`vocab_notebook`): the developer uses it.
  For a visual check, run the app in headless Chrome with `/api/*` answered by fixtures (in
  Playwright, match with `url.pathname.startsWith('/api/')`; a glob like `**/api/**` also
  catches Vite's `/src/api/` modules).
- **Worktrees start from `main`**, not from the branch the main checkout is on. Reset onto the
  right commit first if the task builds on unmerged work.
- Run `npm install` after switching to a branch with different dependencies, or Vite and the
  backend fail to resolve imports.
- `npm install` runs `lefthook install`, which writes the pre-commit hook into the git folder
  every worktree shares, pointing at that checkout. In a throwaway worktree, use
  `npm install --ignore-scripts` so the hook keeps pointing at the main checkout.
- `npm run migration:run` rebuilds `backend/dist`, which can stop a running
  `nest start --watch`; check `curl localhost:3000/api/health` afterwards.
