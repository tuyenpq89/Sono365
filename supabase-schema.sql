-- SoNo365 - Sổ Nợ 365: account profiles, subscriptions and protected ledger snapshots.
-- Auth users are managed by Supabase Auth and the secured user-admin Edge Function.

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


create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text not null default '',
  address text not null default '',
  plan text not null default 'free' check (plan in ('free','pro','lifetime')),
  plan_expires_at timestamptz,
  account_status text not null default 'pending' check (account_status in ('pending','active','suspended','locked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;
revoke all on public.user_profiles from anon;
revoke all on public.user_profiles from authenticated;
grant select on public.user_profiles to authenticated;

drop policy if exists profile_owner_select on public.user_profiles;
create policy profile_owner_select on public.user_profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists user_profiles_status_expiry_idx
  on public.user_profiles (account_status, plan, plan_expires_at);

create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;

create or replace function private.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text := trim(coalesce(new.raw_user_meta_data->>'full_name', ''));
  v_phone text := trim(coalesce(new.raw_user_meta_data->>'phone', ''));
  v_address text := trim(coalesce(new.raw_user_meta_data->>'address', ''));
  v_plan text := coalesce(new.raw_app_meta_data->>'plan', 'free');
  v_expiry timestamptz := nullif(new.raw_app_meta_data->>'plan_expires_at', '')::timestamptz;
  v_status text;
begin
  if v_plan not in ('free','pro','lifetime') then v_plan := 'free'; end if;
  if v_full_name = '' or v_phone = '' or v_address = '' or coalesce(new.email,'') = '' then
    v_status := 'pending';
  elsif v_plan = 'pro' and (v_expiry is null or v_expiry <= now()) then
    v_status := 'suspended';
  else
    v_status := 'active';
  end if;

  insert into public.user_profiles (
    user_id, email, full_name, phone, address, plan, plan_expires_at, account_status
  ) values (
    new.id, coalesce(new.email,''), v_full_name, v_phone, v_address, v_plan, v_expiry, v_status
  )
  on conflict (user_id) do update set
    email = excluded.email,
    updated_at = now();
  return new;
end;
$$;

revoke all on function private.handle_new_user_profile() from public;
revoke all on function private.handle_new_user_profile() from anon;
revoke all on function private.handle_new_user_profile() from authenticated;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function private.handle_new_user_profile();

insert into public.user_profiles (
  user_id, email, full_name, phone, address, plan, plan_expires_at, account_status
)
select
  u.id,
  coalesce(u.email,''),
  trim(coalesce(u.raw_user_meta_data->>'full_name','')),
  trim(coalesce(u.raw_user_meta_data->>'phone','')),
  trim(coalesce(u.raw_user_meta_data->>'address','')),
  case when u.raw_app_meta_data->>'plan' in ('free','pro','lifetime') then u.raw_app_meta_data->>'plan' else 'free' end,
  nullif(u.raw_app_meta_data->>'plan_expires_at','')::timestamptz,
  case
    when coalesce(u.email,'') = ''
      or trim(coalesce(u.raw_user_meta_data->>'full_name','')) = ''
      or trim(coalesce(u.raw_user_meta_data->>'phone','')) = ''
      or trim(coalesce(u.raw_user_meta_data->>'address','')) = '' then 'pending'
    when u.raw_app_meta_data->>'plan' = 'pro'
      and (nullif(u.raw_app_meta_data->>'plan_expires_at','')::timestamptz is null
        or nullif(u.raw_app_meta_data->>'plan_expires_at','')::timestamptz <= now()) then 'suspended'
    else 'active'
  end
from auth.users u
on conflict (user_id) do nothing;

drop policy if exists ledger_owner_select on public.ledger_snapshots;
drop policy if exists ledger_owner_insert on public.ledger_snapshots;
drop policy if exists ledger_owner_update on public.ledger_snapshots;

create policy ledger_active_owner_select on public.ledger_snapshots
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.user_profiles p
      where p.user_id = (select auth.uid())
        and p.account_status = 'active'
        and (p.plan <> 'pro' or (p.plan_expires_at is not null and p.plan_expires_at > now()))
    )
  );

create policy ledger_active_owner_insert on public.ledger_snapshots
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.user_profiles p
      where p.user_id = (select auth.uid())
        and p.account_status = 'active'
        and (p.plan <> 'pro' or (p.plan_expires_at is not null and p.plan_expires_at > now()))
    )
  );

create policy ledger_active_owner_update on public.ledger_snapshots
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.user_profiles p
      where p.user_id = (select auth.uid())
        and p.account_status = 'active'
        and (p.plan <> 'pro' or (p.plan_expires_at is not null and p.plan_expires_at > now()))
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.user_profiles p
      where p.user_id = (select auth.uid())
        and p.account_status = 'active'
        and (p.plan <> 'pro' or (p.plan_expires_at is not null and p.plan_expires_at > now()))
    )
  );
