-- ============================================================
-- SoNo365 — PostgreSQL Schema & Row-Level Security (Supabase)
-- ============================================================

-- 1. Cài đặt cửa hàng / đơn vị ghi nợ theo user
create table if not exists public.shop_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  shop_name text not null default 'Tạp hóa Minh Anh',
  updated_at timestamptz not null default now()
);

-- 2. Danh bạ khách hàng / nhà cung cấp
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  phone text default '',
  category text default 'Khách hàng',
  created_at timestamptz not null default now()
);

-- 3. Sổ công nợ 2 chiều
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('receivable', 'payable')),
  category text not null default 'Khách hàng',
  party_name text not null,
  phone text default '',
  principal numeric(15, 0) not null default 0,
  paid_amount numeric(15, 0) not null default 0,
  interest_rate numeric(5, 2) not null default 0,
  min_payment numeric(15, 0) not null default 0,
  start_date date not null default current_date,
  due_date date,
  note text default '',
  proof_path text default '',
  bookmarked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Lịch sử giao dịch thu/trả từng phần
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null references public.debts(id) on delete cascade,
  pay_date date not null default current_date,
  amount numeric(15, 0) not null check (amount > 0),
  method text not null default 'Chuyển khoản',
  note text default '',
  proof_path text default '',
  created_at timestamptz not null default now()
);

-- Index tối ưu truy vấn theo user_id
create index if not exists idx_contacts_user on public.contacts(user_id);
create index if not exists idx_debts_user_due on public.debts(user_id, due_date);
create index if not exists idx_payments_debt on public.payments(debt_id);

-- ============================================================
-- BẬT ROW-LEVEL SECURITY (CÔ LẬP DỮ LIỆU TUYỆT ĐỐI THEO USER)
-- ============================================================
alter table public.shop_settings enable row level security;
alter table public.contacts enable row level security;
alter table public.debts enable row level security;
alter table public.payments enable row level security;

create policy "shop_settings_owner_all" on public.shop_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "contacts_owner_all" on public.contacts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "debts_owner_all" on public.debts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "payments_owner_all" on public.payments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- PRIVATE STORAGE BUCKET CHO ẢNH BẰNG CHỨNG
-- ============================================================
insert into storage.buckets (id, name, public)
values ('proof-images', 'proof-images', false)
on conflict (id) do nothing;

create policy "proof_images_owner_select" on storage.objects
  for select using (
    bucket_id = 'proof-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "proof_images_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'proof-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "proof_images_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'proof-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
