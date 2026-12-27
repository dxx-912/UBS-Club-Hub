# Bruin Recruiting Hub

Recruiting events and deadlines for UCLA business clubs, in one calendar. See `CLAUDE.md` for the product rules.

**Status: Phase 2 + Instagram** (website, Google Forms and Instagram pipeline feeding the admin review queue). The ICS feed and Report an Error (rest of Phase 3) aren't built yet.

**Current data mode: CSV import.** Until there's a Claude API key, events come from a scheduled task that
writes `imports/events-YYYY-MM-DD.csv` twice a week. An admin uploads it on `/admin/import` (see
"Importing events" below). The pipeline code stays and turns itself off while `ANTHROPIC_API_KEY` is empty.

## Setup

1. **Install**: `npm install` (Node 20+).
2. **Create a Supabase project** at supabase.com.
3. **Run the migrations**: in the Supabase SQL editor, paste and run each file in `supabase/migrations/` in order
   (`0001_init.sql`, `0002_grants.sql`, `0003_pipeline.sql`, `0004_import.sql`, `0005_categories.sql`,
   `0006_meet_the_club.sql`, `0007_business_fraternity.sql`, then `0008_invite_event.sql`). Run `0007` before `npm run seed`:
   `data/clubs.csv` puts Delta Sigma Pi, Alpha Kappa Psi and Sigma Eta Pi in `business_fraternity`.
   Without `0006` or `0008` the site still runs, but saving or importing a `meet_the_club` or `invite_event` event fails with "invalid input value for enum event_type".
   The site expects every migration: without `0004_import.sql` event pages fail with
   "column events.all_day does not exist".
   (Or with the Supabase CLI: `supabase link` then `supabase db push`.)
4. **Env vars**: `cp .env.example .env.local`, then fill in the values from Project Settings → API:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and
   `ADMIN_EMAILS` (comma-separated). For the pipeline also set `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`,
   `CRON_SECRET` and `PIPELINE_CONTACT_URL` (see "Pipeline" below). Leave `ANTHROPIC_API_KEY` empty to
   run in CSV import mode.
5. **Auth redirect**: in Supabase → Authentication → URL Configuration, set Site URL to
   `http://localhost:3000` and add `http://localhost:3000/auth/callback` to Redirect URLs.
   (Add your Vercel URL the same way when you deploy.)
6. **Seed**: `npm run seed` loads `data/clubs.csv`. To also get placeholder events (some approved,
   two pending for the review queue): `npm run seed -- --sample-events`.
7. **Run**: `npm run dev` and open http://localhost:3000. Admin is at `/admin`.

## Scripts

- `npm run dev`: local dev server
- `npm run build`: production build
- `npm test`: unit tests (time zones, dedupe, club and events CSV parsing, form parsing, event visibility,
  personal events storage, pipeline and extraction fixtures)
- `npm run typecheck`, `npm run lint`
- `npm run seed`: upsert clubs and their sources from `data/clubs.csv` (safe to re-run)
- `npm run pipeline`, `pipeline:dry` and `extraction:eval` print "Skipped, no API key" and exit
  cleanly while `ANTHROPIC_API_KEY` is empty
- `npm run pipeline`: run the daily pipeline now, from your machine, and save the results
- `npm run pipeline -- --source <id>`: the same for one source (ids are in the `sources` table)
- `npm run pipeline:dry`: fetch and extract, print the events, save nothing. Add `-- --source <id>` for one source
- `npm run extraction:eval`: run the real prompt on the fixture pages and compare with the expected events
  (calls the Claude API, so it costs a little)

## How it fits together

- `app/(site)/`: student pages: Home (`/`), My Calendar, All dates (`/calendar`), Clubs
- `app/admin/`: login, review queue (`/admin`), events, clubs, import (`/admin/import`). Every admin page and server action
  checks the email allowlist again; `proxy.ts` also redirects anyone not allowed.
- `lib/data.ts`: public reads with the anon key (row level security only shows active clubs and
  approved events), cached for about a minute and refreshed right away when an admin saves.
- `lib/admin-data.ts`, `app/admin/actions.ts`: admin reads and writes with the service role key,
  server side only.
- `lib/visibility.ts`: which event types students see (see "Event visibility" below).
- `lib/personal-events.ts`, `components/usePersonalEvents.ts`: "I got invited" rounds, browser only.
- `lib/time.ts`: times are stored in UTC and shown in Los Angeles time.
- `lib/dedupe.ts`: same club, same type, same day = same event (warns on manual duplicates and
  dedupes pipeline results).
- `lib/pipeline/`: the daily pipeline (fetching, robots.txt, page reading, Linktree, Google Forms,
  saving). `lib/extraction/`: the Claude prompt, output schema and fixtures.
- `lib/import/`: the events import file format and parser. `app/admin/import-actions.ts`: preview and import.
- `app/api/cron/pipeline/route.ts`: the cron entry point. `app/admin/(dashboard)/pipeline/`: runs and
  source health.

## Event visibility and personal events

**Types** (admin label / what students see):

- Public, shown on Home, All dates, My Calendar and club cards: `info_session` (Info session),
  `application_open` (Applications open), `deadline` (students see **Applications close**), `meet_the_club`
  (Meet the club: open events to meet members, like "Meet BC" or "Women in BV").
- Invite only: `coffee_chat`, `interview`, `invite_event` (any other event that is by invitation, such as Professional Night). Approved like any event, but only listed in the club card's
  **Invite-only rounds** section, marked "Invite only", never on calendars.
- Hidden: `other`.

The rule lives in one place, `lib/visibility.ts`. `getPublishedEvents()` in `lib/data.ts` returns public
types only, so every student page gets it; the club directory adds each club's invite-only rounds
separately. The All dates filters offer only the four public types. **The ICS feed (Phase 3) doesn't exist
yet: when it's built, it must read from `getPublishedEvents()` / `filterPublic()` and never include personal
events.** In admin, the review queue, Events list and Import preview mark invite-only and other events
**Hidden from students**. To publish one, change its type.

**"I got invited" (personal events):** on a club card, "I got invited" next to a listed round, or "Add a
round" for one with no listed date, opens a form (round type, title, date, start and end time, location,
logistics, notes), prefilled from the club's event when there is one. Saving puts it in My Calendar's list
and month views with a dashed **Personal** style, whether or not that club is selected, with Edit and Delete.
Rounds without a date go in a "No date yet" list.

Personal events live only in the browser's localStorage (key `brh:personal-events`), linked to the club
slug and the source event id. Every read and write is wrapped in try/catch and checked with zod: bad or
missing data reads as an empty list and bad entries are dropped. They are never sent to Supabase and never
go in the ICS feed. Clearing site data, or switching browsers or devices, loses them.

## Importing events

**Workflow:** the scheduled task writes `imports/events-YYYY-MM-DD.csv`. Open Admin → Import, choose the
file, check the preview, press **Import**, then approve or reject the new rows in the review queue.
Try it with `imports/events.sample.csv` (rows marked `[Sample]`, with one valid timed row, one date-only
deadline, one duplicate, one unknown slug and one bad type).

**File format** (UTF-8 CSV with a header row; column order doesn't matter):

| column | | |
| --- | --- | --- |
| `club_slug` | required | must match a club's slug |
| `type` | required | `info_session`, `application_open`, `deadline`, `meet_the_club`, `coffee_chat`, `interview`, `invite_event` or `other` |
| `title` | required | |
| `starts_at` | required | `YYYY-MM-DD HH:MM` in Los Angeles time, or `YYYY-MM-DD` for all-day items like deadlines |
| `ends_at` | optional | same format |
| `location_or_link`, `application_link` | optional | |
| `source_url` | required | the page the event came from |
| `confidence` | required | 0 to 1 |
| `notes` | optional | shown to reviewers only |

**What the import does:**

- The preview marks every row **Valid**, **Invalid** (with the reasons) or **Duplicate**. Nothing is saved
  until you press Import, and the server checks the file again then; it doesn't trust the preview.
- Times are converted from Los Angeles time to UTC with `lib/time.ts`. A date-only row is stored as
  11:59 PM that day with `all_day` set, so a deadline counts as open all day and shows without a time.
- Duplicates use `lib/dedupe.ts` (same club, type and Los Angeles day). A row matching an event already in
  the hub, in any status, only updates that event's `last_checked_at`, so rejected events stay rejected
  and edits are kept. A row repeating an earlier row in the same file is skipped.
- Valid rows go in as **pending** with their confidence and notes, which the review queue shows.
- Afterwards you get a summary: added, already there, invalid. Limits: 500 KB and 1,000 rows per file.
- `notes` and pipeline evidence can't be read with the public key (`0004_import.sql` grants the public
  only the columns the site shows).

**Without an API key** the cron route answers `200 {"skipped": true, "message": "Skipped, no API key…"}`
without touching the database, the scripts print the same and exit 0, and the Pipeline page shows a notice
pointing to Import instead of errors.

## Pipeline

Once a day the pipeline reads every active club's website, Linktree and application form, asks
Claude to pull out recruiting dates, and puts new ones in the review queue as **pending**. Nothing
goes live until an admin approves it.

**Each source, each day:**

1. Skip it if it was already fetched today (Los Angeles time). Each source is fetched at most once a day.
2. Check robots.txt (on every redirect too) and fetch with the user agent
   `BruinRecruitingHub/1.0 (+PIPELINE_CONTACT_URL)`. Plain fetch only, 15 s timeout, 2 MB cap.
3. Linktree: follow links one level deep, but only to the club's own domains, Google Forms and the
   event sites listed in `KNOWN_EVENT_HOSTS` (`lib/pipeline/config.ts`).
4. Google Forms: read the questions from the public page (never submit anything) and save them to
   `clubs.application_questions`. A form found through a Linktree is used only when the club has no
   application form link of its own. Forms that need a Google sign-in are listed on the Pipeline page.
5. Hash the main text, image links and form questions. If nothing changed, skip Claude and just
   update `last_checked_at` on that page's events.
6. If it changed: send the text plus up to 3 likely flyer images to Claude (`ANTHROPIC_MODEL`), get
   JSON back, validate each event with zod and drop the invalid or past ones.
7. Dedupe (same club, type and LA day, any status). Existing events only get `last_checked_at`
   updated, so rejected events stay rejected and admin edits aren't overwritten. New ones go in as
   pending, with the quote or flyer they came from.
8. Update the source's `last_fetched_at`, `consecutive_failures`, `last_status` and `last_error`.

Each run is logged in `pipeline_runs`: sources checked, skipped, failed, events found and new, and
tokens used.

**Hosting (Vercel Hobby).** Functions stop after 5 minutes and cron runs once a day, so a run is split
into chained calls. Vercel Cron calls `GET /api/cron/pipeline` daily at 14:00 UTC (`vercel.json`; 6 or 7 AM
in LA, give or take an hour on Hobby). The route answers right away and works in the background for
about 200 seconds. If sources are left, it calls itself with the run id and carries on (at most 20 calls).
"Run now" on the admin Pipeline page starts the same route. A run that stops making progress for 15
minutes is marked failed, and only one run goes at a time. Every call must send
`Authorization: Bearer $CRON_SECRET`. Vercel Cron does this for you once `CRON_SECRET` is set in the
project's environment variables.

**Deploying:** run any new migrations (now `0004_import.sql`) before deploying the code that needs them.
To turn the pipeline on, add `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `CRON_SECRET` and `PIPELINE_CONTACT_URL`
in Vercel → Settings → Environment Variables, then deploy. Cron only runs on the
production deployment.

**Tuning extraction:** the prompt is in `lib/extraction/prompt.ts`. Fixture pages, sample answers and
expected events are in `lib/extraction/fixtures/`. `npm test` checks parsing and validation offline, and
`npm run extraction:eval` checks the live prompt against the expected events.

**Things the pipeline won't do:** scrape Instagram (Instagram is read only through the Business Discovery API), use a
headless browser, fetch a page robots.txt disallows, submit forms, or store photos or personal contact
details. Emails and phone numbers are removed from saved quotes and form help text.

## Instagram (Phase 3)

When `INSTAGRAM_ENABLED=true`, the daily pipeline also reads each active club's recent public Instagram
posts (last 30 days, up to 12) through Meta's official **Business Discovery API**. It never scrapes
instagram.com and never opens Instagram in a browser.

**Setup:** in Vercel (and `.env.local`), set:

- `INSTAGRAM_ENABLED=true`
- `IG_USER_ID`: the Instagram professional (Business or Creator) account ID that makes the calls
- `IG_ACCESS_TOKEN`: a long-lived Facebook user token for that account (valid 60 days, so refresh it
  before it expires)

If `INSTAGRAM_ENABLED` isn't `true`, or either key is missing, Instagram is skipped with a note and the
website pipeline runs as before. The admin Pipeline page shows which.

**How it works:**

- Each active club with an `instagram_handle` gets a source of kind `instagram` (created automatically on
  the first run, and updated if the handle changes). Its URL is the club's profile link, kept for tracking
  only and never fetched. Like every source, it's checked at most once a day (Los Angeles time).
- Handles are normalized first: `@club`, `club` and `https://www.instagram.com/club/` all work.
- Each post becomes one page for Claude (caption plus up to 3 flyer images from the API), so every event's
  source link is that post's permalink. Unchanged posts skip Claude. New events go in as **pending** and
  are deduped like website events (same club, type and LA day).
- Business Discovery only returns public Business or Creator accounts. A personal, private, renamed or
  missing account comes back as a Graph API error (for example code 110, subcode 2207013). That club is
  marked **unavailable** with a warning, counted as skipped, and the sync moves on to the next club. These
  show under "Instagram account not available" on the Pipeline page.
- If the token is expired or lacks permission, Instagram stops for that run with the error on the run,
  the clubs aren't marked checked, and the website results are kept.
- `npm run pipeline:dry` includes Instagram when it's enabled and saves nothing.

While there's no Claude API key (CSV import mode) the whole pipeline, Instagram included, stays off.
`scripts/instagram-fetch.mjs` is a separate helper for the scheduled CSV task: it saves posts and flyer
images to `imports/instagram/` for that task to read.
