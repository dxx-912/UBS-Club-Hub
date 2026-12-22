-- Bruin Recruiting Hub: invite_event event type
-- Invite-only recruiting events that aren't a coffee chat or an interview,
-- such as a fraternity's Professional Night. Shown only on the club's card.
-- Existing rows are not reclassified here.
-- ADD VALUE can't run inside a transaction block on older Postgres, so this
-- file has no begin/commit.

alter type event_type add value if not exists 'invite_event' after 'interview';
