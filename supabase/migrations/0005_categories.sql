-- Bruin Recruiting Hub: fewer club categories
-- Real estate, marketing and entrepreneurship clubs (BREA, Bruin Advertising
-- & Marketing Team, Bruin Entrepreneurs) move to "other", and those empty
-- categories are removed. Categories are now: consulting, finance, tech, other.
-- Postgres can't drop enum values, so the type is rebuilt.

begin;

update clubs set category = 'other'
  where category in ('marketing', 'entrepreneurship', 'real_estate');

alter type club_category rename to club_category_old;
create type club_category as enum ('consulting', 'finance', 'tech', 'other');

alter table clubs alter column category drop default;
alter table clubs alter column category type club_category using category::text::club_category;
alter table clubs alter column category set default 'other';

drop type club_category_old;

commit;
