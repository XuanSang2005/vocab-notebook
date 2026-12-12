# Vocab Notebook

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

`npm run dev` starts both servers:

- Frontend at http://localhost:5173 (landing page; your words are at http://localhost:5173/app)
- Backend at http://localhost:3000 (try http://localhost:3000/api/health)

The frontend calls the backend through `/api/...`; in development Vite forwards those requests
to the backend, so no CORS setup is needed.

## Scripts

Run these from the repo root.

| Command                 | What it does                                                                |
| ----------------------- | --------------------------------------------------------------------------- |
| `npm run dev`           | Start frontend and backend together                                         |
| `npm run dev:frontend`  | Start only the frontend                                                     |
| `npm run dev:backend`   | Start only the backend                                                      |
| `npm run build`         | Build the frontend into `frontend/dist` and the backend into `backend/dist` |
| `npm run test`          | Run frontend and backend tests once                                         |
| `npm run lint`          | Lint with oxlint                                                            |
| `npm run format`        | Format all files with Prettier                                              |
| `npm run check`         | Typecheck + lint + format check + tests (CI runs this)                      |
| `npm run migration:run` | Apply pending database migrations                                           |

To add a package, name the side it belongs to: `npm install <package> -w frontend` or
`-w backend`.

### Database migrations

Tables are never changed automatically. After adding or editing a `*.entity.ts` file:

```sh
# 1. Let TypeORM write the migration by comparing the entities with the database
npm run migration:generate -w backend -- src/database/migrations/DescribeTheChange

# 2. Apply it
npm run migration:run

# Undo the last applied migration
npm run migration:revert -w backend
```

### Adding a backend resource

```sh
cd backend
npx nest generate resource words
```

This creates `src/words/` (module, controller, service, DTOs, entity) and registers it in
`src/app.module.ts`.

## Project structure

```
vocab-notebook/
├── frontend/                 Everything that runs in the browser
│   ├── index.html
│   ├── vite.config.ts        Vite, Tailwind, test setup, /api proxy
│   └── src/
│       ├── main.tsx          Entry point: mounts <App />
│       ├── App.tsx           App shell: decides which page to show (the route table)
│       ├── routes.ts         Every URL in the app, in one place
│       ├── pages/            One folder per page
│       │   ├── landing/      Public landing page, shown at /
│       │   │   ├── LandingPage.tsx
│       │   │   ├── sections/ One file per screen: Hero, WordStory, WordRiver, TagShelf, FinalCall
│       │   │   └── motion/   Scroll and reveal animation helpers
│       │   ├── login/        Sign-in page (/login): the form and the animated mascots
│       │   ├── home/         The word list, shown at /app: search, tag filter, sort
│       │   ├── word-form/    Add a word (/app/new) and edit one (/app/words/:id/edit)
│       │   ├── word-detail/  One word (/app/words/:id), with edit and delete
│       │   └── not-found/    Shown for any unknown address
│       ├── components/       Used by two or more pages: AppShell (frame around the notebook
│       │                     pages), NotePaper, Wordmark, styles.ts (shared class names)
│       ├── api/              words.ts (calls /api/words), useLoad.ts (loading hook),
│       │                     auth.ts (sign-in; a placeholder until the backend has accounts)
│       ├── hooks/            usePageTitle.ts
│       ├── types/            Shared TypeScript types (Word, WordInput, limits)
│       ├── styles/
│       │   └── global.css    Tailwind entry point and theme
│       └── test/
│           └── setup.ts      Test setup shared by all frontend tests
├── backend/                  Everything that runs on the server
│   ├── .env.example          Template for .env (database URL, port)
│   ├── nest-cli.json
│   └── src/
│       ├── main.ts           Entry point: starts the server, sets the /api prefix
│       ├── app.module.ts     Root module: lists every module that is active
│       ├── database/
│       │   ├── typeorm.options.ts   How to connect to PostgreSQL (single source)
│       │   ├── database.module.ts   Opens the connection for the app
│       │   ├── data-source.ts       Same connection, for the migration CLI
│       │   └── migrations/          One file per database change
│       ├── validation/       Request-body checking shared by every resource
│       ├── health/           One folder per resource
│       │   ├── health.module.ts
│       │   ├── health.controller.ts        GET /api/health
│       │   └── health.controller.spec.ts
│       └── words/            The words API: GET, POST, PATCH, DELETE /api/words
│           ├── word.entity.ts              The `words` table
│           ├── word.rules.ts               Limits and clean-up rules for a word
│           ├── dto/                        What a request body may contain
│           ├── words.controller.ts         URLs, input, output
│           ├── words.service.ts            Reads and writes the database
│           └── words.controller.spec.ts
└── package.json              Root scripts; frontend and backend are npm workspaces
```

### Where to fix a bug

| Symptom                                    | Look in                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Something looks or behaves wrong on a page | `frontend/src/pages/<that page>/`                                                               |
| The wrong page is shown                    | `frontend/src/App.tsx`                                                                          |
| Colors, fonts or theme everywhere          | `frontend/src/styles/global.css`                                                                |
| Blank page / frontend does not start       | `frontend/src/main.tsx`, `frontend/index.html`                                                  |
| An API call returns the wrong data         | `backend/src/<resource>/<resource>.service.ts` (logic) or `.controller.ts` (URL, input, output) |
| An API URL returns 404                     | The resource's `.controller.ts`, then `backend/src/app.module.ts` (module not imported)         |
| Backend does not start                     | `backend/src/main.ts`, `backend/.env`                                                           |
| Cannot connect to the database             | `backend/.env` (`DATABASE_URL`), `backend/src/database/typeorm.options.ts`                      |
| A table or column is missing               | `backend/src/database/migrations/` (run `npm run migration:run`)                                |
| Frontend cannot reach the backend          | `server.proxy` in `frontend/vite.config.ts`                                                     |

### Conventions

- **Frontend and backend never import from each other.** They talk only over HTTP (`/api/...`).
- **One folder per page** in `frontend/src/pages/`. Components used by only one page live in
  that page's folder.
- **Components used by two or more pages** go in `frontend/src/components/` (create it when
  first needed).
- **Style with Tailwind classes in the JSX.** No per-component CSS files; `global.css` holds
  only theme tokens and base styles.
- **One folder per resource** in `backend/src/` (module, controller, service, entity), imported
  in `backend/src/app.module.ts`. Controllers handle HTTP; services hold the logic.
- **Entities are named `*.entity.ts`** so TypeORM finds them; tables change only through
  migrations.
- **Secrets stay in `backend/.env`**, which is not committed. Keep `.env.example` up to date.
- **Tests sit next to the code** they test: `*.test.tsx` in the frontend, `*.spec.ts` in the
  backend (the NestJS convention, so generated files fit).
