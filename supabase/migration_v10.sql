-- ============================================================
-- CSCREEN Migration v10 — Phase 1A Foundation: profiles
-- อ้างอิง: CSCREEN-Implementation-Spec-Phase1A-1B.md (Rev.2/FROZEN) — Stage 1
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run
-- ขึ้นกับ: ไม่มี (แค่ต้องมี auth.users ซึ่ง Supabase มีให้อยู่แล้ว)
-- ผลกระทบต่อระบบเดิม: ไม่มี — เพิ่มตารางใหม่ 1 ตาราง (profiles) + function/trigger ใหม่เท่านั้น
--                     ไม่แตะ customers/suppliers/materials/stock_in/job_orders/quotations/
--                     invoices/receipts/transactions/cost_items/settings แม้แต่คอลัมน์เดียว
-- Rollback: ดู rollback_v10.sql (ไฟล์คู่กัน)
-- ============================================================

create table if not exists profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  full_name    text not null default '',
  role         text not null default 'sales'
               check (role in ('owner','admin','sales','designer','production','accounting')),
  is_active    boolean not null default false,  -- ต้องรอ Owner/Admin Activate ก่อนใช้ Business Data/Server Action/RPC ใด ๆ
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table profiles is
  'Phase 1A: บทบาท/สิทธิ์ของผู้ใช้ในระบบ — 1 แถวต่อ 1 auth.users, สร้างอัตโนมัติผ่าน trigger on_auth_user_created (role=sales, is_active=false เสมอ)';

-- ── Trigger: auto-insert profile ทุกครั้งที่มี auth.users แถวใหม่ (สมัครสมาชิกใหม่) ──
create or replace function handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into profiles (id, full_name, role, is_active)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), 'sales', false)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_auth_user();

-- ── updated_at auto-touch ──
create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_touch_updated_at on profiles;
create trigger trg_profiles_touch_updated_at
  before update on profiles
  for each row execute function touch_updated_at();

-- ── RLS: ปิดกั้นสูงสุดสำหรับ Stage 1 (ยังไม่มี Users Management UI) ──
-- ผู้ใช้อ่านได้แค่แถวตัวเอง, เขียนไม่ได้เลยผ่าน client (insert มาจาก trigger security definer เท่านั้น
-- update role/is_active รอ Phase ที่มี Owner/Admin Activate UI — RLS ของ UPDATE จะเพิ่มตอนนั้น)
alter table profiles enable row level security;

drop policy if exists profiles_select_own on profiles;
create policy profiles_select_own on profiles
  for select to authenticated
  using (auth.uid() = id);

revoke all on function handle_new_auth_user() from public;
revoke all on function touch_updated_at() from public;
