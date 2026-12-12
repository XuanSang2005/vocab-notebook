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
| `npm run set-key`       | Ask for the AI key (hidden) and save it in `backend/.env`                   |

To add a package, name the side it belongs to: `npm install <package> -w frontend` or
`-w backend`.

### Signing in

Every notebook belongs to one person. The pages under `/app` need a signed-in person and send
anyone else to `/login?next=<the page>`, which brings them back there afterwards; only the
library (`/app/library`) is open to everyone. On the server, every route answers 401 to a
signed-out person unless it is marked `@Public()` (health, sign-in, library), and each person
only ever sees their own words and topics: someone else's is a 404.

There are three ways in, and all three end with the same session cookie:

- **Email and password.** "Create an account" on the sign-in page (`POST /api/auth/sign-up`),
  then "Sign in" (`POST /api/auth/sign-in`). Only a salted scrypt hash of the password is kept
  (`users.password_hash`). This needs only `SESSION_SECRET` (step 1 below). There is no limit on
  how often someone may try a password yet, and no way to reset a forgotten one.
- **Google** and **Facebook** (OAuth 2): the backend sends the browser to the provider, gets
  the person's name, email and picture back, keeps them in the `users` table and sets the
  session cookie. Each provider works once its two keys are in `backend/.env`; without them its
  button says that it is not set up.

A Google, a Facebook and an email account with the same email are three different people.

The words and topics written before there were accounts belong to nobody. The **first** person
to sign in on a server (in any way) gets all of them; until then nobody sees them.

### Sign in with Google and Facebook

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

## Import and export

Words can be imported from a topic's page (**Import**) or the account menu (**Import words**),
and exported from a topic's page (**Export**) or the account menu (**Export all words**). The
code is in `frontend/src/components/import-export/`; the import is saved by
`POST /api/words/import`.

### Import

Paste text or choose a `.csv`, `.tsv` or `.txt` file (UTF-8; a byte order mark is fine). Two
shapes are understood:

- **Quizlet export:** one card per line, the term, a separator, then the definition. Quizlet's
  default separator is a tab; its custom separators comma and semicolon work too (a definition
  may contain the separator, since everything after the first one is the definition).
- **CSV with a header row:** columns named `term` (or `word`, `front`), `meaning` (or
  `definition`, `back`), `example`, `ipa` (or `pronunciation`), `partOfSpeech` (or `pos`),
  `tags` and `notes`, in any order and case. Fields follow RFC 4180: quote a field to put the
  separator, line breaks or doubled quotes (`""`) in it. Tags are split at commas or semicolons
  when the cell has any, otherwise at spaces. Other columns are left out.

The separator (tab, comma or semicolon) is detected, or can be chosen. Before importing, a
preview shows each row and why it would be left out: no term or meaning, a field too long, a
term repeated in the file, or a term already in the chosen topic (the same term in another topic
is imported, with a note). At most 500 words go in one import, all or none.

### Export

- **For Anki** (`<topic>-anki.txt`): UTF-8, tab-separated, with Anki's header lines
  (`#separator:tab`, `#html:true`, `#notetype:Basic`, `#deck:<topic>`, `#columns:` naming
  Front, Back and Tags, `#tags column:3`), so Anki 2.1.54 or newer imports it with no setup
  (File › Import).
  Front: the term, with the pronunciation and part of speech under it. Back: the meaning, the
  example in italics, then the notes. The word's tags become Anki tags. Text is HTML-escaped and
  line breaks become `<br>`. Exporting all words puts each topic in its own deck inside
  "Vocab Notebook" (`#deck column:4`).
- **As CSV** (`<topic>.csv`): a header row with the import's column names, so the file can be
  imported again.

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
│       │   ├── word-list/    Words, one per row, with search, tag chips and sort
│       │   └── agent/        Penny, the helper in the bottom-left corner: mascot and chat
│       │                     window (answers come from api/agent.ts)
│       ├── api/              http.ts (fetch + errors), words.ts, topics.ts, library.ts,
│       │                     reviews.ts (spaced repetition: due words, counts, answers),
│       │                     agent.ts (chat with the helper, her spelling check and "Fill with Penny"), useLoad.ts
│       │                     (loading hook), auth.ts (signing in and up, and who is
│       │                     signed in; a 401 from the API signs the browser out)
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
│   ├── .env.example          Template for .env (database URL, port, AI key, sign-in keys)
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
│       │                     example, IPA and part of speech), answered by Claude (needs
│       │                     ANTHROPIC_API_KEY in backend/.env)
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
