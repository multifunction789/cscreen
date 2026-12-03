-- ============================================================
-- CSCREEN Migration v15 — Phase 1B Schema: job_order_items (Stage 2)
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v14.sql เสมอ)
-- ขึ้นกับ: migration_v14.sql (job_orders ต้องมีอยู่แล้ว — FK อ้างถึง)
-- ผลกระทบต่อระบบเดิม: ไม่มี — ตารางใหม่ทั้งตาราง ไม่มีหน้าเดิมหน้าไหนอ่าน/เขียนตารางนี้
--   (ข้อมูล Product/Size ปัจจุบันยังอยู่ใน job_orders.items jsonb เหมือนเดิม 100% จนกว่าจะมี UI/Migration
--   ย้ายข้อมูลจริงใน Stage หลัง — ตารางนี้แค่ "มีอยู่" รอใช้งาน ยังไม่มีแถวข้อมูลใด ๆ)
-- Rollback: ดู rollback_v15.sql
-- ============================================================

create table if not exists job_order_items (
  id             uuid primary key default gen_random_uuid(),
  job_order_id   uuid not null references job_orders(id) on delete cascade,
  seq            integer not null default 0,
  style_name     text,
  fabric_type    text,
  shirt_color    text,
  screen_color   text,
  technique      text,        -- silk_screen / dtf / embroidery / sublimation / other
  print_position text,
  color_count    integer,
  unit_price     numeric(12,2),
  note           text,
  created_at     timestamptz not null default now()
);

comment on table job_order_items is
  'Phase 1B: รายการสินค้า/แบบต่องาน 1 Job มีได้หลาย item — แทนที่ job_orders.items jsonb (legacy) สำหรับ Job ใหม่';

-- RLS: เปิดใช้แต่ "ยังไม่สร้าง policy ใด ๆ" โดยตั้งใจ — ยังไม่มี UI/Server Action ตัวไหนอ่าน/เขียนตารางนี้ใน Stage นี้
-- (RPC confirm_quotation_to_job() ที่จะสร้างใน Stage 3 เป็น SECURITY DEFINER จึง bypass RLS ได้อยู่แล้ว ไม่ต้องรอ policy)
-- Policy สำหรับผู้ใช้จริงผ่าน client (read ทุกคนที่ active, write ตาม role) จะเพิ่มพร้อม Stage 6 (Job Order V2 UI)
-- ที่รู้ Access Pattern จริงแน่ชัดแล้ว — ปิดกั้นไว้ก่อนตามหลัก "ไม่เปิดสิทธิ์เกินความจำเป็น"
alter table job_order_items enable row level security;
