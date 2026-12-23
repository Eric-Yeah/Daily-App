-- Daily App, migration 0019: "Wann los" and the iCloud calendar "Events" (Edge Function "daily-calendar").
-- Series can start later, end, and leave single days out. daily.calendar_links remembers which event belongs to which
-- routine, and which events the owner rejected. The function uses the owner's own login, so it needs no rights beyond the owner's.
-- The Study App's planning may also read the three new columns (still no address).
--
-- How to apply: Supabase → SQL Editor → New query → paste this file → Run. Safe to run twice.

alter table daily.trips add column if not exists starts_on date;
alter table daily.trips add column if not exists ends_on date;
alter table daily.trips add column if not exists skip_dates date[] not null default '{}';

grant select (starts_on, ends_on, skip_dates) on daily.trips to service_role;

-- No foreign key to trips: a link whose routine is gone says that its event has to be deleted.
create table if not exists daily.calendar_links (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  href     text not null check (char_length(href) between 1 and 500),
  instance text not null default '' check (char_length(instance) <= 10),
  trip_id  uuid not null,
  etag     text not null default '' check (char_length(etag) <= 200),
  snap     jsonb not null check (pg_column_size(snap) <= 20000),
  rejected boolean not null default false,
  primary key (user_id, href, instance)
);

alter table daily.calendar_links enable row level security;

drop policy if exists calendar_links_own on daily.calendar_links;
create policy calendar_links_own on daily.calendar_links
  for all to authenticated
  using (user_id = (select auth.uid()) and (select daily.is_owner()))
  with check (user_id = (select auth.uid()) and (select daily.is_owner()));

revoke all on daily.calendar_links from public, anon, authenticated, service_role;
grant select, insert, update, delete on daily.calendar_links to authenticated;

insert into daily.schema_migrations (version) values ('0019_calendar') on conflict do nothing;
