-- Phone alerts (30 Nov 2026). NEW, additive table: nothing existing is changed.
-- One row per grown-up phone that turned alerts on from the Leader screen.
create table if not exists public.al_push_subs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  endpoint text not null unique,
  created_at timestamptz not null default now(),
  last_alert_at timestamptz
);
-- New tables are no longer granted automatically, so say who may use it. Row security still limits each household to its own rows.
revoke all on public.al_push_subs from anon;
grant select, insert, update, delete on public.al_push_subs to authenticated, service_role;
alter table public.al_push_subs enable row level security;
drop policy if exists al_push_subs_own on public.al_push_subs;
create policy al_push_subs_own on public.al_push_subs
  for all to authenticated
  using (household_id = auth.uid())
  with check (household_id = auth.uid());

-- TO UNDO (alerts stop; nothing else depends on it):
--   drop table if exists public.al_push_subs;
