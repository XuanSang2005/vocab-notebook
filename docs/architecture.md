# Architecture

How Inkling is put together, where things live, and the rules the code follows.

## How the pieces fit

- **Two apps, one HTTP boundary.** `frontend/` is a React single-page app; `backend/` is a
  NestJS API. The browser asks the backend for everything under `/api/...`. The only code
  they share is `shared/` (`@inkling/shared`): the API's request and answer types, limits and
  pure rules such as a phrase's key words, with no React, NestJS or TypeORM in it. The
  backend loads its compiled `shared/dist` (built first by every backend script); the frontend
  reads `shared/src` directly through an alias in `vite.config.ts`. The frontend's
  `src/types/*.ts` re-export it, plus what only the app needs.
- **TypeScript:** `shared` and `frontend` use TypeScript 7; the backend stays on 6, because
  `nest build` needs the compiler API that TypeScript 7's npm package no longer has (see the
  comment at the top of `backend/tsconfig.json`).
- **In development** Vite serves the frontend on its own port and forwards `/api` to the
  backend on port 3000 (`server.proxy` in `frontend/vite.config.ts`), so the browser sees one
  address and needs no CORS.
- **In production** (the Docker image) the backend does both: it answers `/api` and serves the
  built frontend (`frontend/dist`) for every other address, so again there is one address. See
  [deployment.md](deployment.md).
- **A request** goes through the global `SessionGuard` (401 unless the route is `@Public()`,
  see [auth.md](auth.md)), the `ValidationPipe` (the body or query must match its DTO class,
  otherwise 400), then a controller, which hands the work to a service. Services read and
  write PostgreSQL through TypeORM repositories. Rules that need no database (limits,
  grading, scheduling) are plain functions in `*.rules.ts` files, most with a spec beside them.
- **Each page is its own download** (`frontend/src/pages/lazyPages.ts`, `React.lazy`): the
  landing page does not load the notebook. The first page and the likely next one are fetched
  ahead of time. A new page goes in that file as `lazyPage(() => import('./x/XPage.tsx'),
'XPage')`, and in its `PAGES` table (and `NOTEBOOK_PAGES` when it needs a sign-in).
- **A page that breaks** shows a message with "Try again" and "Reload" under the top bar
  (`components/ErrorBoundary.tsx`), which clears on navigation; outside the notebook it covers
  the window. When a page's code is gone after a new version went online, it offers Reload.
- **The service worker** (`frontend/src/sw/`, production builds only) saves the built files so
  the app opens offline, and never touches `/api`. See
  [pwa-and-reminders.md](pwa-and-reminders.md).
- **The API docs** are at `/api/docs` in development (`http://localhost:3000/api/docs`, or
  through Vite). The `@nestjs/swagger` plugin in `backend/nest-cli.json` describes the request
  bodies from the DTO classes and their comments, so DTOs need no extra decorators. The docs
  are off when `NODE_ENV=production` unless `API_DOCS=true`.

## Project structure

```
vocab-notebook/
├── shared/                   @inkling/shared: API types, limits and pure rules both sides use
├── e2e/                      Playwright end-to-end tests (see testing.md)
├── frontend/                 Everything that runs in the browser
│   ├── index.html
│   ├── vite.config.ts        Vite, Tailwind, test setup, /api proxy
│   ├── vite-plugins/         serviceWorker.ts: builds src/sw/sw.ts into dist/sw.js
│   ├── public/               Copied as is: favicon, app manifest, app icons
│   └── src/
│       ├── main.tsx          Entry point: mounts <App />
│       ├── App.tsx           App shell: decides which page to show (the route table)
│       ├── routes.ts         Every URL in the app, in one place
│       ├── pages/            One folder per page
│       │   ├── landing/      Public landing page, shown at /
│       │   │   ├── LandingPage.tsx
│       │   │   ├── sections/ One file per screen: Hero, WordStory, WordRiver, TagShelf, FinalCall
│       │   │   └── motion/   Scroll and reveal animation helpers
│       │   ├── login/        Sign-in page (/login): the Google and Facebook buttons, the
│       │   │                 email form (sign in or create an account) and the animated
│       │   │                 mascots
│       │   ├── home/         The topics shelf, shown at /app: one card per topic, a search
│       │   │                 across every topic, and "Due today" (words to review today)
│       │   ├── topic/        One topic's words (/app/topics/:id): search, tag filter, sort,
│       │   │                 and the pop-up that shares the topic in the library
│       │   ├── library/      The library (/app/library): the topics people have shared, for
│       │   │                 anyone to read, and one shared topic (/app/library/:id)
│       │   ├── word-form/    Edit a word (/app/words/:id/edit)
│       │   ├── word-detail/  One word (/app/words/:id), with edit and delete
│       │   ├── review/       A test on the words due for review (/app/review), or on one
│       │   │                 topic (/app/review?topic=:id): mixed questions the app marks
│       │   │                 right or wrong (quiz.ts makes them; "listen and type" only where
│       │   │                 the browser can speak). Each answer is sent to the server
│       │   │                 (progress.ts), which decides when the word comes back (FSRS)
│       │   └── not-found/    Shown for any unknown address
│       ├── components/       Used by two or more pages: AppShell (top bar and frame around the
│       │   │                 notebook pages), RequireSignIn (sends a signed-out person to
│       │   │                 /login), ProfileMenu, Modal, NewWordDialog and
│       │   │                 NewWordProvider (the one "New word" pop-up, opened by the
│       │   │                 button, the N key or a page), SpeakButton (says a word aloud,
│       │   │                 hooks/useSpeech.ts), TopicDialog, NotePaper, Logo, styles.ts
│       │   ├── word-form/    The form for a word; used by the "New word" pop-up (compact)
│       │   │                 and the edit page (written onto a notebook sheet). Warns
│       │   │                 about a word you already have; "Fill with Penny" suggests
│       │   │                 the meaning, an example, IPA and part of speech
│       │   ├── memory-aid/   "Suggest a memory aid" (under the notes in the word form, and
│       │   │                 on a word's page): Penny's memory trick, word parts and
│       │   │                 collocations; the ticked ones are added to the notes as lines
│       │   │                 ("Memory: …", "Parts: …", "Collocations: …")
│       │   ├── word-list/    Words, one per row, with search, tag chips and sort
│       │   └── agent/        Penny, the helper in the bottom-left corner: mascot and chat
│       │                     window (answers come from api/agent.ts)
│       ├── api/              http.ts (fetch + errors), words.ts, topics.ts, library.ts,
│       │                     reviews.ts (spaced repetition: due words, counts, answers),
│       │                     agent.ts (chat with the helper, her spelling check and "Fill with Penny"),
│       │                     memoryAid.ts ("Suggest a memory aid"), useLoad.ts
│       │                     (loading hook), auth.ts (signing in and up, and who is
│       │                     signed in; a 401 from the API signs the browser out)
│       ├── pwa/              The installable app, page side: registering the service worker
│       │                     and the "new version" toast, the offline strip, "Install app",
│       │                     "Review reminders"
│       ├── sw/               The service worker (sw.ts) and its rules (routing.ts, and
│       │                     notifications.ts for reminders); checked on its own
│       │                     (tsconfig.sw.json), since it runs in a worker
│       ├── hooks/            usePageTitle.ts, useSession.ts (who is signed in),
│       │                     useSpeech.ts (pronunciation, Web Speech API),
│       │                     useEyesFollowPointer.ts (mascot eyes)
│       ├── types/            Shared TypeScript types (Word, Topic, their inputs and limits,
│       │                     what the library shows of a shared topic, and reviews)
│       ├── styles/
│       │   └── global.css    Tailwind entry point and theme
│       └── test/
│           └── setup.ts      Test setup shared by all frontend tests
├── backend/                  Everything that runs on the server
│   ├── .env.example          Template for .env (database URL, port, AI key, sign-in and
│   │                         reminder keys)
│   ├── nest-cli.json         Nest CLI settings, with the @nestjs/swagger plugin (API docs)
│   └── src/
│       ├── main.ts           Entry point: starts the server, sets the /api prefix
│       ├── app.module.ts     Root module: lists every module that is active
│       ├── security/         Rate limits (rate-limit.ts) and security headers (http-security.ts)
│       ├── logging/          pino logs with a request id on every line
│       ├── integration/      Tests against a real PostgreSQL (see testing.md)
│       ├── api-docs/         The API docs at /api/docs (Swagger), outside production
│       ├── frontend/         Serves the built frontend when FRONTEND_DIR is set (the Docker
│       │                     image): its files, and index.html for every page of the app
│       ├── database/
│       │   ├── typeorm.options.ts   How to connect to PostgreSQL (single source)
│       │   ├── database.module.ts   Opens the connection for the app
│       │   ├── data-source.ts       Same connection, for the migration CLI
│       │   └── migrations/          One file per database change
│       ├── validation/       Request-body checking shared by every resource
│       ├── testing/          Fake database and test app shared by the specs; the test app
│       │                     is signed in by default (TestSession: act as another user or
│       │                     as a signed-out visitor)
│       ├── auth/             Signing in: POST /api/auth/sign-up and /sign-in (email and
│       │                     password), GET /api/auth/:provider and its /callback (Google,
│       │                     Facebook), GET /api/auth/session, POST /api/auth/sign-out; the
│       │                     `users` table; SessionGuard (401 unless signed in, see
│       │                     @Public() and @CurrentUser() in session.decorators.ts)
│       ├── topics/           The topics API: GET, POST, PATCH, DELETE /api/topics, and
│       │                     PUT, DELETE /api/topics/:id/publication (share a topic in the
│       │                     library, take it back)
│       ├── library/          The library API, read-only: GET /api/library (shared topics)
│       │                     and GET /api/library/:id (one shared topic with its words)
│       ├── agent/            Penny, the helper: POST /api/agent/chat, /api/agent/check-word
│       │                     and /api/agent/fill-word (suggests a word's Vietnamese meaning,
│       │                     example, IPA and part of speech), and /api/agent/story (a short
│       │                     story with the due words, story.*.ts), /api/agent/talk and
│       │                     /api/agent/talk/grade ("Talk with Penny", talk.*.ts),
│       │                     answered by Claude (needs ANTHROPIC_API_KEY in backend/.env).
│       │                     POST /api/agent/memory-aid
│       │                     suggests a memory trick, the word's real parts (left empty
│       │                     rather than made up) and collocations (memory-aid.*.ts)
│       ├── reminders/        Review reminders (Web Push): GET /api/reminders/key, PUT and
│       │                     DELETE /api/reminders/subscription, the `push_subscriptions`
│       │                     table, and the job that sends them when words are due
│       ├── reviews/          Spaced repetition (FSRS, ts-fsrs): GET /api/reviews/due,
│       │                     GET /api/reviews/summary, POST /api/reviews (quiz answers; the
│       │                     grade comes from right/wrong, question kind and time); the
│       │                     `review_cards` and `review_logs` tables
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
├── docs/                     The documentation the README links to
├── docker/                   entrypoint.sh: applies migrations, then starts the backend
├── Dockerfile                The production image (docs/deployment.md)
├── docker-compose.yml        The app and PostgreSQL on one machine
├── CLAUDE.md                 Notes for coding agents
└── package.json              Root scripts; frontend and backend are npm workspaces
```

## Where to fix a bug

| Symptom                                    | Look in                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Something looks or behaves wrong on a page | `frontend/src/pages/<that page>/`                                                               |
| The wrong page is shown                    | `frontend/src/App.tsx`                                                                          |
| Colors, fonts or theme everywhere          | `frontend/src/styles/global.css`                                                                |
| Blank page / frontend does not start       | `frontend/src/main.tsx`, `frontend/index.html`                                                  |
| Old version, or wrong page, offline        | `frontend/src/sw/`, then DevTools → Application → Clear site data                               |
| An API call returns the wrong data         | `backend/src/<resource>/<resource>.service.ts` (logic) or `.controller.ts` (URL, input, output) |
| An API URL returns 404                     | The resource's `.controller.ts`, then `backend/src/app.module.ts` (module not imported)         |
| Backend does not start                     | `backend/src/main.ts`, `backend/.env`                                                           |
| An answer is 429 (too many requests)       | `backend/src/security/rate-limit.ts`, or Penny's daily limit in `backend/src/agent/ai.rules.ts` |
| A page shows "Something went wrong"        | The browser console, then that page's folder (`components/ErrorBoundary.tsx` shows the message) |
| Cannot connect to the database             | `backend/.env` (`DATABASE_URL`), `backend/src/database/typeorm.options.ts`                      |
| A table or column is missing               | `backend/src/database/migrations/` (run `npm run migration:run`)                                |
| Frontend cannot reach the backend          | `server.proxy` in `frontend/vite.config.ts`                                                     |
| The Docker image does not start            | `docker compose logs app`, then `docker/entrypoint.sh` and [deployment.md](deployment.md)       |

## Conventions

- **Frontend and backend never import from each other.** They talk only over HTTP (`/api/...`),
  and share only what is in `shared/`: a type or rule both sides need goes there, never
  copied.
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

## Adding a backend resource

```sh
cd backend
npx nest generate resource words
```

This creates `src/words/` (module, controller, service, DTOs, entity) and registers it in
`src/app.module.ts`.
