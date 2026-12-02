-- SoNo365 - Sổ Nợ 365: one complete ledger snapshot per authenticated account.
-- Apply to a new Supabase project. Auth users are managed by Supabase Auth.
create table if not exists public.ledger_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and jsonb_typeof(payload->'debts') = 'array'
    and jsonb_typeof(payload->'contacts') = 'array'
  ),
  updated_at timestamptz not null default now()
);
alter table public.ledger_snapshots enable row level security;
revoke all on public.ledger_snapshots from anon;
grant select, insert, update on public.ledger_snapshots to authenticated;
create policy ledger_owner_select on public.ledger_snapshots
  for select to authenticated using ((select auth.uid()) = user_id);
create policy ledger_owner_insert on public.ledger_snapshots
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy ledger_owner_update on public.ledger_snapshots
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
