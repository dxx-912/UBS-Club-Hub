-- Bruin Recruiting Hub: table privileges
-- Some Supabase projects do not grant access to new tables automatically,
-- so grant it explicitly. Row level security (0001_init.sql) still decides
-- which rows each role can see.

grant usage on schema public to anon, authenticated, service_role;

-- Public site: read only. RLS limits this to active clubs and approved events.
grant select on clubs, events to anon, authenticated;

-- Server (seed script, admin actions, pipeline): full access. Bypasses RLS.
grant select, insert, update, delete on clubs, events, sources to service_role;
