-- Daily App, migration 0018: routines. "Wann los" also takes fixed appointments without a drive, with an end, and ones
-- that belong to school (they pause during the school holidays).
-- The Study App's planning (Edge Function "claude-mcp", service_role) may now read the name and the times, so it can
-- plan around them. It still cannot read any address.
-- Note: running 0001 again grants service_role all tables; run this file again afterwards.
--
-- How to apply: Supabase → SQL Editor → New query → paste this file → Run. Safe to run twice.

alter table daily.trips add column if not exists end_at time;
alter table daily.trips add column if not exists school_only boolean not null default false;

-- Empty start and destination: a routine without a drive (both or neither)
alter table daily.trips drop constraint if exists trips_origin_check;
alter table daily.trips add constraint trips_origin_check check (origin = '' or char_length(origin) between 3 and 200);
alter table daily.trips drop constraint if exists trips_destination_check;
alter table daily.trips add constraint trips_destination_check check (destination = '' or char_length(destination) between 3 and 200);
alter table daily.trips drop constraint if exists trips_drive_check;
alter table daily.trips add constraint trips_drive_check check ((origin = '') = (destination = ''));
alter table daily.trips drop constraint if exists trips_end_check;
alter table daily.trips add constraint trips_end_check check (end_at is null or end_at > arrive_at);

revoke all on daily.trips from service_role;
grant select (user_id, title, arrive_at, end_at, weekdays, trip_date, school_only) on daily.trips to service_role;

insert into daily.schema_migrations (version) values ('0018_routines') on conflict do nothing;
