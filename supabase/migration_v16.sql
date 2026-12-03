-- ============================================================
-- CSCREEN Migration v16 — Phase 1B Schema: job_order_variants (Stage 2)
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v15.sql เสมอ)
-- ขึ้นกับ: migration_v15.sql (job_order_items ต้องมีอยู่แล้ว — FK อ้างถึง)
-- ผลกระทบต่อระบบเดิม: ไม่มี — ตารางใหม่ทั้งตาราง (Size Matrix ปัจจุบันยังอยู่ใน job_orders.items jsonb เหมือนเดิม)
-- Rollback: ดู rollback_v16.sql
-- ============================================================

create table if not exists job_order_variants (
  id                 uuid primary key default gen_random_uuid(),
  job_order_item_id  uuid not null references job_order_items(id) on delete cascade,
  size_label         text not null,     -- 'SS','S','M','L','XL','2XL' หรือกำหนดเองได้
  qty                integer not null default 0 check (qty >= 0),
  created_at         timestamptz not null default now()
);

comment on table job_order_variants is
  'Phase 1B: Size Matrix ของแต่ละ job_order_items — จำนวนรวมของ Job = SUM(qty) คำนวณตอน query ไม่เก็บซ้ำเป็นคอลัมน์';

alter table job_order_variants enable row level security;
-- เหตุผลเดียวกับ migration_v15.sql — ยังไม่สร้าง policy จนกว่าจะถึง Stage ที่มี Access Pattern จริง
