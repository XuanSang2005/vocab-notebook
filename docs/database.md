# Database

## Migrations

Tables are never changed automatically. After adding or editing a `*.entity.ts` file:

```sh
# 1. Let TypeORM write the migration by comparing the entities with the database
npm run migration:generate -w backend -- src/database/migrations/DescribeTheChange

# 2. Apply it
npm run migration:run

# Undo the last applied migration
npm run migration:revert -w backend
```

- **Where they are:** `backend/src/database/migrations/`, one file per change, named
  `<timestamp>-<Change>.ts`. They run in timestamp order and each runs once; the `migrations`
  table remembers which ones have.
- **Generated or written by hand.** Since the first few, most migrations are written by hand
  with a round timestamp one step after the last (`1797200700000-AddWordFocus.ts`): an
  `up` and a `down` with plain SQL, and a comment on what changes and which entity it
  matches. A generated one should be read and given the same comment.
- **Never `synchronize`.** `synchronize: false` in `backend/src/database/typeorm.options.ts`
  is what keeps TypeORM from changing tables by itself; leave it off.
- **The scripts build first.** `npm run migration:*` runs `nest build`, then the TypeORM CLI on
  `dist/database/data-source.js`, which reads `DATABASE_URL` from `backend/.env`.
- **In Docker** pending migrations are applied each time the container starts, before the app
  (`docker/entrypoint.sh`, see [deployment.md](deployment.md#migrations)).
