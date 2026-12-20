-- Bruin Recruiting Hub: Phase 2 pipeline
-- Adds the pipeline_runs log, source health fields, and the evidence the
-- review queue shows next to each extracted event.

-- Runs ------------------------------------------------------------------

create table pipeline_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null check (trigger in ('cron', 'admin', 'cli')),
  status text not null default 'running' check (status in ('running', 'done', 'partial', 'failed')),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  hops integer not null default 0,
  sources_checked integer not null default 0,
  sources_skipped integer not null default 0,
  sources_failed integer not null default 0,
  events_found integer not null default 0,
  events_new integer not null default 0,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  errors jsonb not null default '[]'::jsonb
);

create index pipeline_runs_started_at_idx on pipeline_runs (started_at desc);
create index pipeline_runs_status_idx on pipeline_runs (status);

-- Sources: health -------------------------------------------------------
-- last_status: ok | unchanged | failed | blocked (robots.txt) | needs_login

alter table sources
  add column last_status text,
  add column last_error text;

-- Events: where the pipeline found it -----------------------------------

alter table events
  add column evidence_text text,
  add column evidence_image_url text,
  add column run_id uuid references pipeline_runs (id) on delete set null;

create index events_source_url_idx on events (source_url);

-- Access ----------------------------------------------------------------
-- Server only (service role). No public policies.

alter table pipeline_runs enable row level security;
grant select, insert, update, delete on pipeline_runs to service_role;
