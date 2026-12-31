# Habitus

Habitus is a learning project by Md Azizul Hakim, originating in Dhaka,
Bangladesh. Practise spoken translations with timed exercises, speech
transcription, AI feedback, and a personal learning dashboard.

Stack: React, TypeScript, Vite, FastAPI, PostgreSQL, and Gemini.

The browser records audio without producing a transcript. The backend evaluates
it in two Gemini steps using the same API key:

1. `GEMINI_MODEL_STEP_1` transcribes the audio and scores fluency. It does not
   receive the exercise prompt or preferred solutions.
2. `GEMINI_MODEL_STEP_2` scores accuracy, grammar, and naturalness and provides
   feedback using the transcript, exercise prompt, language
   direction, and preferred solutions.

Both models default to `gemini-3.5-flash-lite`. Set them independently in
`backend/.env` or Render's environment settings, then restart or redeploy the
backend. These replace the unused `GEMINI_MODEL` setting. Step one's model must
accept audio, and both models must support their configured thinking levels.
`GEMINI_THINKING_LEVEL_STEP_1` and `GEMINI_THINKING_LEVEL_STEP_2` independently
control reasoning effort. Both default to `HIGH`; accepted values are `MINIMAL`,
`LOW`, `MEDIUM`, and `HIGH` (case-insensitive), subject to model support.
`GEMINI_EVALUATION_TIMEOUT_SECONDS` sets one overall evaluation budget, including
both steps, audio conversion, and retries. It defaults to 20 seconds and must be
a positive, finite number. Upload, database access, and network time are additional.

A temporary server failure or network timeout permits one automatic retry per
step (at most two attempts per step using the same API key). Invalid requests,
authentication errors, and rate-limit responses are not retried. Neither Whisper
nor browser speech recognition is used.

## Accounts and practice preferences

Manual signup requires a full name, unique username, password, native language,
and target language. Email is not collected or accepted by manual registration.
Usernames use 3–30 English letters, numbers, or underscores, start with a letter,
and are stored in lowercase. Password login uses the username.

Frontend language selectors share the static catalog in
`frontend/src/lib/languages.ts`: English, German, and Spanish, with Bangla fixed
as the source language. They do not fetch `/languages`. Update this catalog when
adding or removing supported practice languages; the backend still validates
language selections against its database.

Google sign-in is available on login and registration when `GOOGLE_CLIENT_ID`
is configured on the backend. New Google users confirm their full name and
choose a unique username, with Bangla as the source and English as the initial
practice language. Returning Google users receive the existing Habitus session
cookies and access tokens, identified by their Google subject. Google accounts
store the email supplied by Google. Manual and Google accounts are separate;
creating a Google account requires an available username and starts its own
practice history. Existing manual users continue logging in with their username
and password.

Migration `3adf10b047cd` adds a unique Google subject and permits a null password
hash for Google accounts. At least one authentication method is required.
Google credentials are verified on the backend against the configured client ID
and a short-lived browser nonce. The runtime config endpoint supplies the public
client ID to the frontend. See the Google setup instructions in `DEPLOYMENT.md`.

Signed-in visitors to `/practice` go directly to exercises for their saved
language pair. Guests retain the language picker. The dashboard saves target
language changes; choosing the saved target as a new native language swaps the
pair in one update.

Migration `c6d8e2f41a90` intentionally resets existing accounts: it deletes all
users and their saved scores before introducing the required fields. This reset
was chosen for the learning project. Exercise content and languages are retained;
deleted account data cannot be restored by downgrading the migration.

## Public exercise samples

Exercises use `is_public` to control guest access. Guests can browse the catalog
metadata and practise public samples; other exercises require login for both
the prompt and evaluation API. Signed-in users can access all active exercises
in their native-language direction. List responses never include prompts or
preferred solutions, even for signed-in users.

Migration `d7e9f3a52b01` makes the first two active exercises, ordered by ID, public
within each CEFR level and language pair. It preserves accounts and scores.
New exercises default to `is_public = false`; change individual flags in Supabase
to curate the public samples. This flag is independent of `is_active`.

Catalog exports preserve `is_public`. Older exports without this flag import as
locked exercises, so select their public samples explicitly after import.

For example, after choosing an exercise ID from your catalog:

```sql
-- Replace 42 with the exercise you want to make public.
UPDATE public.exercises SET is_public = true WHERE exercise_id = 42;
-- Use false instead of true to require login again.
```

## Exercise titles

Exercises have a required, non-empty `title` of at most 30 characters, written
in the source language. Aim for two or three words. Titles must be distinct
within a source/target language pair. The list, session confirmation, and exercise page display the title; IDs
continue to identify exercises and their saved scores.

Migration `e8fa04b63c12` adds the column and assigns neutral placeholders to
existing rows without exposing prompt excerpts. Migration `f90b15c74d23` reduces
the limit to 30 characters and shortens three earlier Bangla labels. After
applying both migrations, manually run
[backend/sql/update_exercise_titles.sql](backend/sql/update_exercise_titles.sql)
in Supabase SQL Editor to apply the approved 122 Bangla titles. The script stops
if the exercise IDs, language pair, or source text no longer match the supplied
CSV. It updates titles only and can be rerun against the same catalog.

New SQL inserts must include `title`. Version 2 and later catalog exports preserve titles
and require them on import. Version 1 exports remain supported, with neutral
source-language placeholders for missing titles; curate those labels afterward.

## Exercise topics

The Topics page links into the exercise catalog. Each exercise has one topic
shared across language pairs and levels. Checking multiple topics shows
exercises in any selected topic, and the CEFR filter narrows that list.

Migration `b21d37e96f45` creates and seeds `topics`. Existing exercises and
inserts without a topic use Others. Assign a more specific topic by its slug:

```sql
-- Use your exercise ID and the slug of its topic.
UPDATE exercises
SET topic_id = (SELECT topic_id FROM topics WHERE slug = 'travel')
WHERE exercise_id = 42;
```

Catalog exports since version 3 include topic names and assignments by slug.
Version 5 stores preferred translations and optional CEFR labels together in
the `solutions` column. Each entry has a `text` field and may include a
`level` field, for example `[{"text": "I go to school.", "level": "A1"}]`.
Each level can have up to two distinct translations. A solution can use any
CEFR level independently of the exercise level, or be left unlabelled.
Older catalog exports can still be imported. Their original
translations and any labels are converted into the new format.
Version 1 and 2 imports assign exercises to Others.

## Saved exercise results

Signed-in learners can choose **View result** or **Practise again** for a
completed exercise. Only the latest valid evaluation is retained for each user
and exercise: its scores, recognized speech, feedback, and completion timestamp.
Failed requests and invalid speech do not replace an existing result. Recordings
are not stored. The review page reads preferred solutions from the exercise;
generated recommendations and feedback-language metadata are not saved.

Migration `a10c26d85e34` adds nullable `recognized_translation`, `feedback`, and
timezone-aware `completed_at` fields to `user_exercises`. Existing scores are
preserved; unavailable older details are labelled until a new valid attempt
replaces them. Completion times are displayed in the viewer's local timezone.
The authenticated `/api/v1/practice/{source}/{target}/exercises/{id}/result`
endpoint returns only the current user's result, including results from earlier
language preferences.

The profile's **Practice history** lists completed exercises across all language
pairs, newest first, with ten entries per page and links to saved results. It
uses the latest result per exercise, not an attempt archive: redoing an exercise
updates its position. Older results without timestamps appear last. The private
`/api/v1/users/me/exercise-history` endpoint accepts `limit` (1–50, default 10)
and `offset` (zero or greater). Equal completion times use descending exercise
IDs for consistent pagination.

## Development

Use Python 3.12, Node.js 24, and PostgreSQL. From the repository root:

```bash
cd backend
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` with your database URL, a random JWT secret, and Gemini key.
Generate a secret locally with `openssl rand -hex 32`. Never commit credentials.

```bash
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload
```

In a second terminal, from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

The frontend runs at http://localhost:5173; API documentation is at
http://localhost:8000/docs. Migrations populate languages, but the exercise
catalog must be imported separately. See the deployment guide for transferring
an existing catalog.

## Deployment and release

Follow [DEPLOYMENT.md](DEPLOYMENT.md). The root Dockerfile builds React and serves
it through FastAPI on the same origin. `render.yaml` selects a free Render
service. PostgreSQL and profile pictures use a separately configured Supabase
project. Existing account authentication remains managed by Habitus.

See [GitHub Releases](https://github.com/Ashik590/Habitus/releases) for version
history, release notes, and known limitations.

## Checks

```bash
cd frontend
npm run build
npm run lint
```

```bash
cd backend
.venv/bin/python -m compileall -q app
.venv/bin/python -m unittest discover -s tests -v
```

Deployment checks: register, log in, refresh the page, upload and remove a
profile picture, submit an exercise, and verify its score in the dashboard.
Visit `/profile` directly to check React routing. Check `/api/v1/health/database`
to confirm database connectivity. These commands and checks must be run by the
developer before publishing a release.
