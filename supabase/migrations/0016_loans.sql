-- Daily App, migration 0016: "Verliehen und geschuldet" (things and money lent or borrowed).
-- Same Row Level Security as the tasks (0001): own rows only, and only for the owner.
-- One difference on purpose: service_role gets no rights here. The Edge Functions (AI, briefings, read-aloud)
-- use that role, so they cannot read this table at all.
-- Note: running 0001 again grants service_role all tables; run this file again afterwards.
--
-- How to apply: Supabase → SQL Editor → New query → paste this file → Run. Safe to run twice.

create table if not exists daily.loans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  direction  text not null check (direction in ('lent', 'borrowed')),
  person     text not null check (char_length(person) between 1 and 60),
  amount     numeric(12, 2) check (amount > 0),
  item       text check (char_length(item) between 1 and 120),
  loan_date  date not null default (now() at time zone 'Europe/Berlin')::date,
  due_date   date,
  done       boolean not null default false,
  done_at    timestamptz,
  created_at timestamptz not null default now(),
  constraint loans_amount_or_item check ((amount is null) <> (item is null)),
  constraint loans_due_after_start check (due_date >= loan_date)
);
create index if not exists loans_user_done on daily.loans (user_id, done);

alter table daily.loans enable row level security;

drop policy if exists loans_own on daily.loans;
create policy loans_own on daily.loans
  for all to authenticated
  using (user_id = (select auth.uid()) and (select daily.is_owner()))
  with check (user_id = (select auth.uid()) and (select daily.is_owner()));

revoke all on daily.loans from public, anon, authenticated, service_role;
grant select, insert, update, delete on daily.loans to authenticated;

insert into daily.schema_migrations (version) values ('0016_loans') on conflict do nothing;
