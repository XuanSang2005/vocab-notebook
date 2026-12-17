# Testing

What runs where, and how to run each kind of test locally.

| Kind                     | Command                                         | Needs                      | In `npm run check` |
| ------------------------ | ----------------------------------------------- | -------------------------- | ------------------ |
| Unit and component tests | `npm run test` (or `-w frontend`, `-w backend`) | Nothing                    | Yes                |
| Coverage                 | `npm run test:coverage`                         | Nothing                    | No                 |
| Integration tests        | `npm run test:integration -w backend`           | A PostgreSQL test database | No                 |
| Schema check             | `npm run migration:check -w backend`            | A migrated database        | No                 |
| End-to-end tests         | `npm run test:e2e`                              | A PostgreSQL test database | No                 |

CI (`.github/workflows/ci.yml`) runs all of them, plus `npm audit --audit-level=high` and a
build of the Docker image.

## Unit and component tests

Vitest in every workspace (`shared`, `frontend`, `backend`); they never reach a server or a
database. How they fake the API and the database is in [CLAUDE.md](../CLAUDE.md#tests).
`npm run test:coverage` writes reports to `frontend/coverage` and `backend/coverage`.

## Integration tests (real PostgreSQL)

`backend/src/integration/` boots the whole backend on a real database and covers the SQL that
fakes cannot: one person never seeing another's topics and words, case-insensitive topic names,
and a review answer saving its card and log. Each run wipes the database and runs every
migration, so use one made for it; a database without "test" in its name is refused.

```sh
createdb vocab_notebook_test
TEST_DATABASE_URL=postgres://localhost/vocab_notebook_test npm run test:integration -w backend
```

## Schema check

`npm run migration:check -w backend` fails when an entity was changed without a migration (it
asks TypeORM to generate one and expects nothing). Run it against a database with every
migration applied:

```sh
DATABASE_URL=postgres://localhost/vocab_notebook_test npm run migration:run
DATABASE_URL=postgres://localhost/vocab_notebook_test npm run migration:check -w backend
```

## End-to-end tests (Playwright)

`e2e/` drives Chromium through the main flows: create an account, a topic and a word; sign out
and in; the redirect to sign in; the public library. Playwright builds and starts the backend
(after its migrations) on port 3180 and the built frontend (`vite preview`) on port 4180; change
them with `E2E_API_PORT` and `E2E_WEB_PORT`. No AI key is needed.

```sh
npx playwright install chromium      # once
TEST_DATABASE_URL=postgres://localhost/vocab_notebook_test npm run test:e2e
```

## Before each commit

`npm install` sets up a lefthook pre-commit hook (`lefthook.yml`) that runs oxlint and Prettier
on the staged files. Skip it once with `git commit --no-verify` (or `LEFTHOOK=0`). Worktrees
share one hook folder, so `npm install` in a worktree points the hook at that worktree.

## Dependencies

Dependabot (`.github/dependabot.yml`) opens pull requests weekly: minor and patch updates
grouped, each major update on its own, and GitHub Actions updates grouped.
