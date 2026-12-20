-- Bruin Recruiting Hub: meet_the_club event type
-- Open events to meet members (such as "Women in BV" or "Meet BC").
-- Existing rows are not reclassified; admins change types in the review queue.
-- ADD VALUE can't run inside a transaction block on older Postgres, so this
-- file has no begin/commit.

alter type event_type add value if not exists 'meet_the_club' after 'deadline';
