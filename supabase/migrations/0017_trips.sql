-- Daily App, migration 0017: "Wann los" (places to drive to and when to be there).
-- Same Row Level Security as the loans (0016): own rows only, and only for the owner. service_role gets no rights,
-- so no Edge Function (AI, briefings, read-aloud) can read the addresses. The app itself sends one start and one
-- destination to the function "daily-route" when it needs a travel time. Travel times are never stored (Google's terms).
-- Note: running 0001 again grants service_role all tables; run this file again afterwards.
--
-- How to apply: Supabase → SQL Editor → New query → paste this file → Run. Safe to run twice.

create table if not exists daily.trips (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  origin      text not null check (char_length(origin) between 3 and 200),
  destination text not null check (char_length(destination) between 3 and 200),
  arrive_at   time not null,
  weekdays    smallint[] not null default '{}' check (weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]), -- 1 = Monday
  trip_date   date,
  buffer_min  smallint not null default 10 check (buffer_min between 0 and 120),
  created_at  timestamptz not null default now(),
  constraint trips_days_or_date check ((trip_date is not null) <> (cardinality(weekdays) > 0))
);
create index if not exists trips_user on daily.trips (user_id);

alter table daily.trips enable row level security;

drop policy if exists trips_own on daily.trips;
create policy trips_own on daily.trips
  for all to authenticated
  using (user_id = (select auth.uid()) and (select daily.is_owner()))
  with check (user_id = (select auth.uid()) and (select daily.is_owner()));

revoke all on daily.trips from public, anon, authenticated, service_role;
grant select, insert, update, delete on daily.trips to authenticated;

insert into daily.schema_migrations (version) values ('0017_trips') on conflict do nothing;
