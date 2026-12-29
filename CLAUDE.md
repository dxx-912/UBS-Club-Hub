# Bruin Recruiting Hub

A website that shows recruiting events and deadlines for every UCLA business club in one place, updated automatically from public sources. Built by Daniel Xing with the Undergraduate Business Society (UBS). Full PRD: "UCLA UBS ATS PRD" Google Doc.

Read this file before every task. If a request conflicts with it, ask before building.

## Product in one paragraph

Students, especially first years and transfers, miss info sessions, coffee chats and application deadlines because each club posts them separately on Instagram, its website, Linktree or Discord. This hub collects that public information daily, has an admin approve it, and shows it in one calendar students can filter, personalize and subscribe to. Clubs never sign up or submit anything.

## Scope

In scope:
- Public recruiting information for UCLA business clubs
- A student-facing site with no login
- An admin review queue and manual editing
- A daily pipeline that collects and extracts events

Out of scope (do not build):
- Applications. Students apply through each club's own form; we only link to it.
- Club accounts, club logins or club submissions
- Ranking or reviewing clubs
- Non-business organizations and non-business professional fraternities (business fraternities such as Delta Sigma Pi, Alpha Kappa Psi and Sigma Eta Pi are in scope, under the business_fraternity category)
- Any data about individual people, except digest subscriber emails

## Hard rules

1. Instagram data comes ONLY through Meta's Business Discovery API (Instagram Graph API). Never scrape instagram.com, never use unofficial Instagram libraries or headless browsers on Instagram. If no token is configured, skip Instagram cleanly.
2. Respect robots.txt on every website. Fetch each source at most once a day.
3. Nothing extracted by the pipeline goes live without admin approval (status = pending until approved). Auto publish is a later decision, not a default.
4. Every published event shows its source URL and last checked date.
5. Store only public club information. Never store member names, photos or personal contact details.
6. Secrets live in env vars only. Never commit keys.

## Users

- Student: browses clubs, picks clubs, sees their dates on a calendar, adds dates to their own calendar. No login.
- Admin: UBS Technology Committee member. Reviews the queue, edits events, maintains the club list. Login with one shared password (ADMIN_PASSWORD).

## Stack

- Next.js (App Router, TypeScript), Tailwind
- Supabase: Postgres, row level security
- Vercel hosting, Vercel Cron for the daily job
- Claude API with vision for extraction (text plus flyer images)
- Resend for the weekly digest (later phase)
- Website fetching: plain fetch first; Playwright or Firecrawl only for pages that need JavaScript

## Data model

clubs
- id, name, slug, category (consulting | finance | tech | business_fraternity | other), description, website_url, instagram_handle, linktree_url, application_form_url, application_questions (json, nullable), active (bool)

events
- id, club_id, type (info_session | coffee_chat | application_open | deadline | meet_the_club | interview | invite_event | other), title, starts_at, ends_at (nullable), location_or_link, application_link, source_url, found_at, last_checked_at, confidence (0 to 1), status (pending | approved | rejected)

sources
- id, club_id, url, kind (website | instagram | linktree | form), last_hash, last_fetched_at, consecutive_failures

subscribers (later phase)
- id, email, club_ids, created_at, unsubscribe_token

Seed clubs from /data/clubs.csv (columns match the clubs table).

## Features and priority

P0 = launch, P1 = soon after, P2 = later. Build P0 first.

Student site
- P0 Home with a "Closing This Week" section, then upcoming events
- P0 My Calendar: multi-select dropdown of clubs; an empty month calendar fills with those clubs' approved pre-application events and deadlines. Selection saved in localStorage and the URL.
- P0 Full calendar with list and month views
- P0 Filters by event type and club category
- P0 Club directory with a card per club: category, description, links, upcoming dates
- P0 Source link and last checked date on every event
- P0 Mobile first
- P1 Expandable section on each club card: application questions (if known) and direct links to the form, website and Instagram
- P1 ICS feed for all clubs or a selected set
- P1 Report an Error button on events
- P1 Weekly email digest
- P2 First year guide page explaining business club recruiting
- P2 Sync selected clubs across devices (needs student login)

Admin
- P0 Shared password login
- P0 Review queue: approve, edit, reject pending events
- P0 Manual add and edit for events and clubs; delete events in any status
- P1 Source health view and alert after repeated failures
- P1 Auto publish above a confidence threshold (off by default)

Pipeline
- P0 Daily job over all active sources
- P0 Hash content; skip unchanged sources
- P0 Extract events with Claude from page text and images, returning JSON that matches the events table plus a confidence score
- P0 Dedupe: same club, same type, same date counts as the same event
- P0 Insert new events as pending; update last_checked_at on events still present
- P1 Instagram through Business Discovery API, behind an env flag
- P1 Follow Linktree links one level deep
- P1 Read public Google Forms and save question text to clubs.application_questions
- Past events move to an archive view automatically

## Current data mode: CSV import (no API key yet)

Until UBS funds the Claude API, events come from a scheduled Claude task, not the in-app pipeline.

- A scheduled task checks each club's website and Linktree twice a week and writes a file to /imports named events-YYYY-MM-DD.csv.
- An admin uploads that file on the admin Import page. Every row goes in as pending and is reviewed in the queue like pipeline events.
- The in-app pipeline code stays. When ANTHROPIC_API_KEY is not set, the cron route and scripts must exit cleanly with a clear message, not fail.

Import file format (UTF-8 CSV with a header row):
- club_slug: must match clubs.slug (required)
- type: info_session | application_open | deadline | meet_the_club | coffee_chat | interview | invite_event | other (required)
- title (required)
- starts_at: "YYYY-MM-DD HH:MM" in Los Angeles time, or "YYYY-MM-DD" for all-day items such as deadlines (required)
- ends_at: same format, optional
- location_or_link, application_link: optional
- source_url: the page the event came from (required)
- confidence: 0 to 1 (required)
- notes: optional, shown to the reviewer only

Import rules: validate every row with zod, report invalid rows and unknown slugs without stopping the import, dedupe with lib/dedupe.ts (a duplicate only updates last_checked_at), and show a summary (added, already there, invalid).

## Event visibility and personal events

Public by default (shown on Home, All dates, My Calendar, club cards and the ICS feed):
- info_session
- application_open
- deadline (applications close)
- meet_the_club (open events to meet members, such as "Women in BV" or "Meet BC")

Invite-only (stored and approved like any event, but never shown in default views):
- coffee_chat
- interview
- invite_event (any other recruiting event that is by invitation only, such as a fraternity's Professional Night)

Hidden by default: other (workshops, socials and anything else). Admins can change an event's type in the review queue.

"I Got Invited" (personal events):
- Each club card lists that club's invite-only rounds (coffee chats, interviews) with dates when known, marked invite only.
- A student who is invited adds a round to My Calendar from the club card. The club's listed date is filled in when known; the student can set or change the date, time, location, logistics and notes. A student can also add a round with no listed date.
- Personal events show in My Calendar's list view and month view, clearly marked as personal, and can be edited or removed.
- Personal events live only in the student's browser (localStorage, wrapped in try/catch). Never send them to Supabase or include them in the public ICS feed. P1: download one personal event as an .ics file.

## Conventions

- TypeScript strict. Validate external data and Claude output with zod before writing to the database.
- Server-side only for the pipeline and anything using service keys.
- Times stored in UTC, displayed in America/Los_Angeles.
- Keep extraction prompts in /lib/extraction with example inputs and outputs, so they can be tested.
- Write a small test for dedupe and for parsing Claude's output.
- Plain, friendly copy on the site. No jargon.

## Build phases

Stop after each phase so it can be tested.
1. Schema, seed script, student site and admin with manual events (target: live for winter recruiting, early January 2027)
2. Website and Google Forms pipeline feeding the review queue
3. Instagram integration, ICS feed, Report an Error
4. Weekly digest and the remaining P1 and P2 items

## Open questions (do not decide these in code; ask)

- Final list of clubs and categories
- Auto publish threshold
- Whether the site launches under the UBS name and domain
- Who pays for API and hosting costs

## Env vars

NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, ADMIN_PASSWORD, CRON_SECRET, INSTAGRAM_ENABLED, IG_USER_ID, IG_ACCESS_TOKEN, RESEND_API_KEY

## Automatic import (scheduled task)
- scripts/import-events.ts imports an events CSV into Supabase with the same rules as the admin Import page (lib/import/csv.ts, lib/dedupe.ts): new rows go in as pending, a match on club + type + LA day only refreshes last_checked_at, invalid rows are skipped. It never approves anything.
- The scheduled task runs the bundled copy, scripts/dist/import-events.mjs, because its sandbox can't run the Mac build of tsx. After changing the script or lib/import, rebuild it with `npm run build:import` (needs esbuild) and commit the bundle.
- `--sql` writes the same import as one SQL statement (imports/events-YYYY-MM-DD.sql) for running through the Supabase connector when the database host isn't reachable.
- scripts/instagram-fetch.mjs reads club posts only through Meta's Business Discovery API (needs IG_USER_ID and IG_ACCESS_TOKEN in .env.local); it skips cleanly without them.
