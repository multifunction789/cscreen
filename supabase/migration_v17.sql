-- ============================================================
-- CSCREEN Migration v17 — Phase 1B Schema: job_status_history (Stage 2)
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v14.sql เสมอ)
-- ขึ้นกับ: migration_v14.sql (job_orders), migration_v10.sql (profiles) — FK อ้างถึงทั้งคู่
-- ผลกระทบต่อระบบเดิม: ไม่มี — ตารางใหม่ทั้งตาราง ไม่มีอะไรเขียนลงตารางนี้จนกว่าจะมี RPC/Server Action ใน Stage ถัดไป
-- Rollback: ดู rollback_v17.sql
-- ============================================================

create table if not exists job_status_history (
  id             uuid primary key default gen_random_uuid(),
  job_order_id   uuid not null references job_orders(id) on delete cascade,
  field_changed  text not null,   -- job_status | payment_status | artwork_status | production_status | next_action
  previous_value text,
  new_value      text,
  note           text,
  changed_by     uuid references profiles(id) on delete set null,
  changed_at     timestamptz not null default now()
);

comment on table job_status_history is
  'Phase 1B: Audit log ของการเปลี่ยนสถานะ/next_action ทุกครั้ง (ทั้ง 4-status + next_action) — เป็น Activity Timeline บน Job Order UX';

alter table job_status_history enable row level security;
-- ยังไม่สร้าง policy — ตารางนี้ถูกเขียนผ่าน RPC/Server Action เท่านั้นในทุก Stage ถัดไป (ไม่มี client เขียนตรง)
-- Policy สำหรับ "อ่าน" (แสดง Timeline บน Job Order UX) จะเพิ่มพร้อม Stage 6
