-- Bruin Recruiting Hub: Phase 1 schema
-- Tables: clubs, events, sources (see CLAUDE.md "Data model").
-- All times are stored in UTC (timestamptz).

create extension if not exists pgcrypto;

-- Enums -----------------------------------------------------------------

create type club_category as enum (
  'consulting', 'finance', 'tech', 'marketing',
  'entrepreneurship', 'real_estate', 'other'
);

create type event_type as enum (
  'info_session', 'coffee_chat', 'application_open',
  'deadline', 'interview', 'other'
);

create type event_status as enum ('pending', 'approved', 'rejected');

create type source_kind as enum ('website', 'instagram', 'linktree', 'form');

-- Clubs -----------------------------------------------------------------

create table clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category club_category not null default 'other',
  description text,
  website_url text,
  instagram_handle text,
  linktree_url text,
  application_form_url text,
  application_questions jsonb,
  active boolean not null default true
);

create index clubs_active_idx on clubs (active);

-- Events ----------------------------------------------------------------

create table events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs (id) on delete cascade,
  type event_type not null,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location_or_link text,
  application_link text,
  source_url text not null,
  found_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  confidence real not null default 1 check (confidence >= 0 and confidence <= 1),
  status event_status not null default 'pending',
  check (ends_at is null or ends_at >= starts_at)
);

create index events_starts_at_idx on events (starts_at);
create index events_status_idx on events (status);
create index events_club_id_idx on events (club_id);

-- Sources ---------------------------------------------------------------

create table sources (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs (id) on delete cascade,
  url text not null,
  kind source_kind not null,
  last_hash text,
  last_fetched_at timestamptz,
  consecutive_failures integer not null default 0,
  unique (club_id, url)
);

create index sources_club_id_idx on sources (club_id);

-- Row level security ----------------------------------------------------
-- The public (anon) key can only read active clubs and approved events of
-- active clubs. Every write, and every read of pending/rejected events or
-- sources, happens on the server with the service role key after an admin
-- allowlist check. The service role bypasses RLS.

alter table clubs enable row level security;
alter table events enable row level security;
alter table sources enable row level security;

create policy "Public can read active clubs"
  on clubs for select
  to anon, authenticated
  using (active);

create policy "Public can read approved events of active clubs"
  on events for select
  to anon, authenticated
  using (
    status = 'approved'
    and exists (select 1 from clubs c where c.id = events.club_id and c.active)
  );

-- sources: no policies, so no public access at all.
