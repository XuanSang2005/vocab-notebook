# Installable app and review reminders

## Installable app (PWA)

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

## Review reminders (push notifications)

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
sent. The reminders are sent by the backend process itself. Several copies of the backend may
run: each reminder run takes PostgreSQL advisory lock 736463 (`REMINDER_LOCK_KEY` in
`backend/src/reminders/reminder-scheduler.ts`), so one copy at a time sends and the others skip
that run. Nothing else in the database may use that lock key. When the backend stops
(SIGTERM, Ctrl+C), the run in progress finishes the person it is on and stops; whoever is left
gets their reminder from the next run.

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
