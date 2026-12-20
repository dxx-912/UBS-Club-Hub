-- Bruin Recruiting Hub: CSV import
-- Events can now come from an admin CSV upload (see CLAUDE.md "Current data
-- mode: CSV import"). Adds all-day events (date-only deadlines) and a notes
-- field that only reviewers see.

alter table events
  add column all_day boolean not null default false,
  add column notes text;

-- Keep notes (and pipeline evidence) away from the public key. Row level
-- security still limits anon to approved events of active clubs; these
-- column grants limit which columns of those rows it can read.
revoke select on events from anon, authenticated;
grant select (
  id, club_id, type, title, starts_at, ends_at, all_day,
  location_or_link, application_link, source_url, last_checked_at, status
) on events to anon, authenticated;
