# Review and Penny

How the review page asks about due words, and the parts of it that Penny, the AI helper,
writes and grades. Penny needs `ANTHROPIC_API_KEY` (see [deployment.md](deployment.md)).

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

## Penny's model, costs and daily limit

Every call to Claude goes through one service, `backend/src/agent/ai.service.ts`
(`AiService.ask(userId, feature, request)`); the settings, feature names and messages are in
`ai.rules.ts`.

- **Model:** `AI_MODEL` in `backend/.env`, default `claude-haiku-5-5`, for every feature. A
  request gives up after 60 seconds and the SDK retries it up to twice.
- **Prompt caching:** the chat caches its instructions, the notebook and the conversation so
  far, so each later message of a conversation reads them from the cache. The other features
  cache their fixed instructions where those are long enough to be cached (fill, grading,
  practice questions, story; memory aid and talk are close to the minimum).
- **Usage:** every answered call is kept in the `ai_usage` table (user, feature, model, day,
  input, output, cache-read and cache-write tokens) and logged as one line. To see what each
  feature costs:

  ```sql
  SELECT day, feature, count(*), sum(input_tokens), sum(output_tokens),
         sum(cache_read_tokens), sum(cache_write_tokens)
  FROM ai_usage GROUP BY 1, 2 ORDER BY 1 DESC;
  ```

- **Daily limit:** each person may make `AI_DAILY_CALL_LIMIT` AI calls a day (default 200;
  `0` means no limit), counted per server day. Past it the AI routes answer 429 "Penny has
  helped you a lot today and needs a rest" without calling Claude, and the app carries on
  without her: the review asks its own questions, and the story and talk pages offer the
  usual review. Two requests at the same moment may overshoot the limit by a call or two.
- **No key:** without `ANTHROPIC_API_KEY` (or with a rejected one) the AI routes answer 503
  and the app falls back the same way.
