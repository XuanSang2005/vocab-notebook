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
| `npm run vapid-keys`    | Make the key pair for review reminders and save it in `backend/.env`        |
| `npm run make-icons`    | Draw the app icons from `frontend/public/favicon.svg` (needs Google Chrome) |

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

### Installable app (PWA)

The app can be installed on a phone or computer ("Install app" in the profile menu in Chrome
and Edge, "Add to Home Screen" in Safari). It then opens at `/app` in its own window.

- **Manifest:** `frontend/public/manifest.webmanifest` (name, colours, icons). Its
  `share_target` makes the installed app a target of Android's share sheet: sharing text or a
  link opens `/app/capture?title=…&text=…&url=…`.
- **Icons:** `frontend/public/icons/` and `apple-touch-icon.png`, drawn from the logo by
  `npm run make-icons`. Run it again after changing `favicon.svg`.
- **Service worker:** `frontend/src/sw/sw.ts`, built into `dist/sw.js` by
  `frontend/vite-plugins/serviceWorker.ts`, which writes in the list of every built file.
  It saves those files on install, so the app opens without a connection; every page of the
  app is answered with the saved `index.html`. **`/api` is never cached** and never answered by
  the worker (that includes the Google and Facebook redirects under `/api/auth`): words and
  sign-ins always come from the server. Each build gets its own cache; older ones are deleted.
  The rules are in `frontend/src/sw/routing.ts`.
- **Production only.** The worker is registered only by a production build
  (`frontend/src/pwa/serviceWorker.ts`), never by `npm run dev` or the tests.
- **Updates:** a new build installs in the background; the toast "A new version is ready"
  appears, and "Reload" switches to it.
- **Offline:** a strip under the top bar says "You're offline". Pages that need the server
  show their usual error; nothing is kept for offline use.

To try it locally, build and serve the production files (the browser only allows a service
worker on `localhost` or HTTPS):

```sh
npm run build -w frontend
npm run preview -w frontend          # http://localhost:4173, /api goes to the backend on :3000
```

Open http://localhost:4173/app in Chrome, then DevTools → **Application**: _Manifest_ shows the
icons and any errors (and has an install link), _Service workers_ shows `sw.js` as activated,
and _Cache storage_ shows `vocab-notebook-<version>`. Tick _Offline_ under _Service workers_ (or
in the _Network_ tab) and reload: the app still opens and shows the offline strip. To see the
update toast, change something, build again and reload the page once. To start over, use
_Storage_ → _Clear site data_. The share target only works from an installed app on Android.

### Review reminders (push notifications)

FSRS only works if the learner comes back when words are due, so the app can send a push
notification then: "8 words are waiting — about 3 minutes" (about 20 seconds a word). Tapping it
brings the app forward on the review page (`/app/review`), or opens it there.

- **Turning them on:** "Review reminders" in the profile menu, a switch per browser. Turning it
  on asks the browser for permission, subscribes through the service worker's PushManager with
  the server's public key and sends the subscription to the server; turning it off removes it
  from both. The line under the switch says when it cannot work: a browser without push
  (Safari on iPhone only has it in an app added to the Home Screen), notifications blocked for
  the site, no keys on the server, or `npm run dev` (no service worker there, see above).
  Code: `frontend/src/pwa/reminders.ts` and `ReminderItem.tsx`; the worker shows the
  notification (`frontend/src/sw/sw.ts`, rules in `notifications.ts`).
- **Sending them:** `backend/src/reminders/`. Every 15 minutes the backend looks at everyone
  with reminders on and counts their words that are due now. The rules (`reminders.rules.ts`)
  keep it from nagging: nothing between 22:00 and 08:00 in the server's time zone, nothing to
  someone who answered a review question in the last hour, at least 5 hours between two
  reminders, and after one, the next only once they have reviewed since or more words have
  come due (an ignored reminder is not repeated about the same words). A subscription the push
  service calls gone (404 or 410) is deleted.
- **API:** `GET /api/reminders/key` (the public key, or null when not set up),
  `PUT /api/reminders/subscription` and `DELETE /api/reminders/subscription`, for the signed-in
  person only. The subscriptions are in the `push_subscriptions` table.

To set them up, run the new migration and make the VAPID key pair (it signs the messages, so
push services know they come from this server):

```sh
npm run migration:run
npm run vapid-keys -- mailto:you@example.com    # writes VAPID_* into backend/.env
```

Then restart the backend. The subject is an address where push services can reach whoever runs
the app. Keep the keys: browsers subscribe with the public key, so new keys stop everyone's
reminders until they turn them on again (the script keeps existing keys unless given
`--force`). Without the keys the switch says "Not set up on this server yet" and nothing is
sent. The reminders are sent by the backend process itself: run one copy of it.

To try it locally, use the production build, since the service worker only exists there:

```sh
npm run build -w frontend
npm run preview -w frontend          # http://localhost:4173, /api goes to the backend on :3000
```

Open http://localhost:4173/app, sign in and turn on "Review reminders" in the profile menu. To
see a notification without waiting for words to come due, use DevTools → **Application** →
_Service workers_ → **Push** with a message such as
`{"title":"Time to review","body":"3 words are waiting — about a minute","url":"/app/review"}`.
For a real one, have a word due now and no review in the last hour; the backend sends it within
15 minutes (between 08:00 and 22:00).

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
  `tags`, `notes` and `focus` (or `key words`), in any order and case. Key words that are not
  words of the term are left out, with a warning. Fields follow RFC 4180: quote a field to put the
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
  "Inkling" (`#deck column:4`).
- **As CSV** (`<topic>.csv`): a header row with the import's column names, so the file can be
  imported again.

## Words you mix up

When a review answer is wrong and the learner picked another of their own words (pick the
word, pick the meaning, or "true" for another word's meaning), the answer is sent with that
word's id (`chosenWordId`) and kept on the review log (`review_logs.chosen_word_id`).

- `GET /api/reviews/confusions?days=30` lists the pairs mixed up at least twice, either way
  round, in the last 30 days (at most 90), the most mixed up first, at most 10. The rule is in
  `backend/src/reviews/confusions.rules.ts`.
- `POST /api/agent/compare-words` (`{ wordIds: [a, b] }`) is Penny's comparison card: what
  tells the two apart, in Vietnamese, and one English example sentence per word. It is kept in
  the `word_comparisons` table, one row per user and pair, and written again only when either
  word's term or meaning changes (`backend/src/agent/compare.*`).
- The **Missed words** page shows the pairs under the missed words ("Words you mix up"). Each
  opens the card and a short practice: each example with the word left out, and only the two
  words to choose from. Its answers are saved like review answers, kind `pick-between`.

Run `npm run migration:run` after pulling this: it adds `review_logs.chosen_word_id` and the
`word_comparisons` table.

## Review with a story

When at least four words are due, the review page (before the first answer) and the home
page's "Due today" panel offer **Review with a story** (`/app/review/story`). Penny writes a
passage of about 80 words that uses 4 to 6 of the due words once each
(`POST /api/agent/story`, needs the AI key); the learner types each missing word, with its
first letters as a hint. Each gap is saved as one `story-blank` answer, marked like Penny's
other gap question: a spelling slip, or the word in another form ("affect" where the story
says "affected"), counts as right but at most Hard. Afterwards the passage shows the words in
place (tap one for its meaning), and one or two comprehension questions follow; those are not
saved.

The server checks every passage before sending it (`backend/src/agent/story.rules.ts`): each
word used exactly once, in a form of the word, not written anywhere else in the passage, and a
length of 50 to 130 words. A passage that fails is asked for once more; after that the page
says Penny could not write one and offers the usual review, as it does when Penny is
unavailable.

## Key words of a phrase

Most notebook entries are phrases ("meet hygiene standards", "a clear career path"), and what
a learner must remember in one is usually a single part: the partner verb (**meet**, not
"reach"), the adjective (a **clear** career path), the preposition (give someone credit
**for**). A word can carry those **key words** (`words.focus`): one to three words of its term,
side by side, as the term writes them. The server checks them on save
(`backend/src/words/word-focus.ts`) and drops them when the term changes and they no longer
fit; the frontend reads them the same way (`frontend/src/types/focus.ts`).

- **Every typed gap asks for the key words only**, the rest of the phrase left in the sentence:
  Penny's `context-blank` sentence and the story (`failed to ____ hygiene standards`,
  answer "met"), the learner's own example (`fill-blank`), and `type-term`, which shows the
  meaning and the phrase with its key words left out. Penny is told the key words and the
  server accepts only a gap that is a form of them. A typed answer is graded against what the
  gap holds; the whole phrase typed around it counts as right, the key words in another form
  as a slip (`frontend/src/pages/review/focus.ts`). A word without key words is asked for
  whole, as before (a pattern word for its longest fixed part).
- **Penny fills them in.** When the app opens, before writing the next review's questions,
  `POST /api/agent/word-focus` has her pick and save key words for up to 30 due phrases that
  have none (`backend/src/agent/focus.*`, `frontend/src/pages/review/keyWords.ts`). An answer
  that is not words of the term, or is a slot such as "someone", is dropped. "Fill with Penny"
  suggests them too.
- **The learner can change them**: the word form's "Key words" field (shown once the term is a
  phrase), highlighted in the term on the word's page, and the CSV's `focus` column.

Run `npm run migration:run` after pulling this: it adds `words.focus`.

## Hints

Every typed gap (`context-blank`, `fill-blank`, `type-term` and the story's gaps) has a
**Hint** button. Each press shows a little more in the hint line under the question (announced
to screen readers): for an answer of several words, one more whole word ("kept u… w…"); for a
single word, one more letter, up to half of it ("me…" for "meet"). In a story it helps with the
gap the cursor is in. A right answer after any hint is sent like a spelling slip (`typo: true`,
the field `POST /api/reviews` already takes), so FSRS rates it Hard at most
(`frontend/src/pages/review/hints.ts`).

## Penny's questions in the usual review

A word met before is asked with Penny's kinds (`frontend/src/pages/review/plan.ts`), which take
turns in an order shuffled once per review, each kind's turns spread evenly:

| Level                               | Kinds (weight)                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| learning (still on its first steps) | context-blank 1, pick-usage 1, translate 1                                      |
| review (learned)                    | translate 2, write-sentence 1, answer-question 1, context-blank 1, pick-usage 1 |

So a learned word is translated from Vietnamese a third of the time: most words are phrases,
and Penny writes the Vietnamese sentence so that the exact phrase is the natural way to say it.
Any natural translation that uses the phrase correctly is right, even when its other words
differ from Penny's. In **answer-question**, Penny asks a short question about the learner's
life ("What do you do when you want to rest well before an important day?") without the word
in it, and the learner answers in a sentence or two with it. Translate and answer-question are
written ahead (`POST /api/agent/practice-questions`) and graded by Penny
(`POST /api/agent/grade-sentence`); when she cannot write one, the word is asked the app's own
way, and when she cannot grade, the learner can try again or judge it themselves. A graded
answer is Good when right (whatever the speed), Hard with a small slip, Again when wrong.

## Talk with Penny

Beside the story, the review page (before the first answer) and the home page's "Due today"
panel offer **Talk with Penny** (`/app/review/talk`) when at least four words are due. The page
takes 4 to 8 due words, of one topic when one has at least four due (words met before first,
as for a story), and Penny asks two to four short questions (`POST /api/agent/talk`), each to
be answered with two or three of them, shown as "Use: …". She grades each answer word by word
(`POST /api/agent/talk/grade`): used well, a small slip, or wrong or left out, with a note in
Vietnamese, a note on the whole answer and a better version. Each word is saved as one
`talk-answer` answer, rated like the other written answers.

The server checks Penny's questions before sending them (`backend/src/agent/talk.rules.ts`):
every word in exactly one question, two or three words to a question, only words asked about,
no word written out in a question, and bounded lengths. A set that fails is asked for once
more; then the page says Penny could not think of questions and offers the usual review, as it
does when Penny is unavailable. A grade must judge every word of its question exactly once.

## Project structure

```
vocab-notebook/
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
└── package.json              Root scripts; frontend and backend are npm workspaces
```

### Where to fix a bug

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
