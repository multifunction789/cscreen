-- ============================================================
-- CSCREEN Migration v13 — Phase 1A Foundation: brands
-- อ้างอิง: CSCREEN-Implementation-Spec-Phase1A-1B.md (Rev.2/FROZEN) — Stage 1
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v10.sql เสมอ
--          เพราะ RLS policy ของตารางนี้อ้างอิง profiles)
-- ผลกระทบต่อระบบเดิม: ไม่มี — ตารางใหม่ทั้งตาราง ไม่มีหน้าเดิมหน้าไหนอ่าน/เขียนตารางนี้
-- ค่า Seed: คัดลอกตรงจาก lib/shop.js ของจริงในซอร์สโค้ด (ตรวจแล้ว ไม่ได้เดา) — ช่องที่ shop.js ไม่มีข้อมูล
--          (เช่น logo_url, theme, bank ชื่อสถาบันการเงิน) ปล่อยเป็น null ไว้ ไม่ใส่ค่าสมมติ
-- Rollback: ดู rollback_v13.sql
-- ============================================================

create table if not exists brands (
  id            uuid primary key default gen_random_uuid(),
  code          text unique not null,
  name          text not null,
  legal_name    text,
  address       text,
  tax_id        text,
  phone         text,
  email         text,
  logo_url      text,
  bank_account  jsonb,        -- { bank, account_name, account_no }
  theme         jsonb,        -- { primary_color, accent_color }
  footer_note   text,
  is_default    boolean not null default false,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

comment on table brands is
  'Phase 1A: ข้อมูล Brand สำหรับพิมพ์เอกสาร multi-brand (Quotation/Invoice เต็มรูปแบบเป็น Phase 2) — Stage 1 สร้างตารางแค่ตารางเดียว ยังไม่มี UI จัดการ';

alter table brands enable row level security;

drop policy if exists brands_select_active_users on brands;
create policy brands_select_active_users on brands
  for select to authenticated
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active));

drop policy if exists brands_write_owner_admin on brands;
create policy brands_write_owner_admin on brands
  for all to authenticated
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active and p.role in ('owner','admin')))
  with check (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active and p.role in ('owner','admin')));

-- ── Seed ค่าเริ่มต้นจาก lib/shop.js (SHOP constant) ──
insert into brands (code, name, address, tax_id, phone, bank_account, footer_note, is_default, is_active)
values (
  'CSCREEN',
  'C-Screen สกรีนเสื้อ-ตัด-เย็บ-ปัก ครบวงจร',
  '68/148 หมู่บ้านอมรทรัพย์ ซอยอยู่วิทยา 18 ถนนสุวินทวงศ์ แขวงกระทุ่มราย เขตหนองจอก กรุงเทพมหานคร 10530',
  '1710700062477',
  '063-635-6423, 093-949-6997',
  jsonb_build_object(
    'account_no', '014-8-09870-0',
    'account_name', 'นางสาวสุพรรัตน์ พรมเชียงสาชูโชค'
  ),
  'สาขาหนองจอก | LINE: @cscreen639 | FB: C-SCREEN',
  true,
  true
)
on conflict (code) do nothing;
