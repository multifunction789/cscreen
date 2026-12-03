-- ============================================================
-- CSCREEN Migration v18 — Phase 1B Schema: job_files (Stage 2)
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v14.sql เสมอ)
-- ขึ้นกับ: migration_v14.sql (job_orders), migration_v10.sql (profiles) — FK อ้างถึง; customers มีอยู่แล้วเดิม
-- ผลกระทบต่อระบบเดิม: ไม่มี — ตารางใหม่ทั้งตาราง ไฟล์ที่อัปโหลดผ่าน /api/drive/upload เดิมยังทำงานเหมือนเดิมทุกจุด
--   (URL ยังถูกเก็บใน job_orders.items jsonb เหมือนเดิม — ตารางนี้เป็นแค่ metadata index ใหม่ที่ยังไม่มีใครเขียนเข้า)
-- Rollback: ดู rollback_v18.sql
-- ============================================================

create table if not exists job_files (
  id              uuid primary key default gen_random_uuid(),
  customer_id     uuid references customers(id) on delete set null,
  job_order_id    uuid references job_orders(id) on delete cascade,
  file_type       text not null
                  check (file_type in ('artwork','mockup','reference','production','qc','customer_document','marketing')),
  file_name       text not null,
  drive_file_id   text,
  drive_folder_id text,
  url             text not null,
  uploaded_by     uuid references profiles(id) on delete set null,
  uploaded_at     timestamptz not null default now()
);

comment on table job_files is
  'Phase 1B: Metadata Index ของไฟล์ (Google Drive เป็น source of truth จริง) — ค้นหา/แสดงไฟล์ตาม Job/Customer ได้เร็วโดยไม่ต้องยิง Drive API ทุกครั้ง';

alter table job_files enable row level security;
-- ยังไม่สร้าง policy — ยังไม่มีจุดใดในแอปเขียนตารางนี้ (การอัปโหลดปัจจุบันยังเก็บ URL ใน items jsonb เหมือนเดิม)
-- Policy จะเพิ่มพร้อม Stage 6 เมื่อ uploadJobFile()/listJobFiles() Server Action ถูกสร้างจริง
