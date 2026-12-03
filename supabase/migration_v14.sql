-- ============================================================
-- CSCREEN Migration v14 — Phase 1B Schema: ALTER job_orders (Stage 2)
-- อ้างอิง: CSCREEN-Implementation-Spec-Phase1A-1B.md (Rev.2/FROZEN) section 2, Stage 8 "Stage 2"
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run
-- ขึ้นกับ: migration_v10.sql (profiles), migration_v13.sql (brands) — ต้องมีทั้งคู่ก่อน เพราะมี FK อ้างถึง
-- ผลกระทบต่อระบบเดิม:
--   - เพิ่มคอลัมน์ใหม่ล้วน ๆ ลงตาราง job_orders ที่มีอยู่แล้ว (add column if not exists ทุกบรรทัด)
--   - คอลัมน์ 4-status ใหม่เป็น NOT NULL + DEFAULT → แถวเดิมทุกแถวจะถูกเติมค่า default อัตโนมัติทันที
--     (job_status='Active', payment_status='Unpaid', artwork_status='Not Started', production_status='Waiting')
--     ค่านี้ "ยังไม่ใช่" การ map จาก status เดิมที่ถูกต้อง — การ map จริงเกิดใน Stage 4 (migration_v17_backfill
--     ที่จะตามมา, เทียบเท่า migration_v12/013 ใน Spec เดิม) Stage 2 นี้แค่ทำให้คอลัมน์มีอยู่และไม่ null เท่านั้น
--   - หน้า Job Order/Quotation/Invoice/Production เดิมทั้งหมด "ไม่ถูกแก้" ยังอ่าน/เขียนแค่คอลัมน์เดิม
--     (status, total, deposit, items ฯลฯ) เหมือนเดิมทุกประการ ไม่รู้จักคอลัมน์ใหม่เลย จึงทำงานได้ปกติ 100%
--   - ไม่มีการ DROP/RENAME คอลัมน์เดิมแม้แต่คอลัมน์เดียว — invoice_id ตรวจแล้วเป็น nullable อยู่แล้วที่ระดับ DB
--     (ไม่เคยมี NOT NULL constraint จริง เป็นแค่ required ฝั่ง React form) คำสั่ง DROP NOT NULL จึงเป็น no-op ปลอดภัย
-- Rollback: ดู rollback_v14.sql
-- ============================================================

alter table job_orders add column if not exists job_status text not null default 'Active'
  check (job_status in ('Active','On Hold','Completed','Cancelled'));
alter table job_orders add column if not exists payment_status text not null default 'Unpaid'
  check (payment_status in ('Unpaid','Partially Paid','Paid'));
alter table job_orders add column if not exists artwork_status text not null default 'Not Started'
  check (artwork_status in ('Not Started','Designing','Waiting Customer Approval','Revision','Approved'));
alter table job_orders add column if not exists production_status text not null default 'Waiting'
  check (production_status in ('Waiting','Preparing','In Production','QC','Ready to Deliver','Delivered'));

alter table job_orders add column if not exists next_action text;

alter table job_orders add column if not exists quotation_id uuid references quotations(id) on delete set null;
alter table job_orders add column if not exists assigned_to  uuid references profiles(id) on delete set null;
alter table job_orders add column if not exists brand_id     uuid references brands(id) on delete set null;
alter table job_orders add column if not exists created_by   uuid references profiles(id) on delete set null;

alter table job_orders add column if not exists is_urgent        boolean not null default false;
alter table job_orders add column if not exists artwork_due_date date;
alter table job_orders add column if not exists problem_note     text;

-- Job Selling Price Snapshot (Requirement #7 / Spec section 11)
alter table job_orders add column if not exists sales_subtotal numeric(12,2);
alter table job_orders add column if not exists discount       numeric(12,2) not null default 0;
alter table job_orders add column if not exists sales_amount   numeric(12,2);   -- Ex VAT = subtotal - discount
alter table job_orders add column if not exists vat_amount     numeric(12,2) not null default 0;
alter table job_orders add column if not exists sales_total    numeric(12,2);   -- Ex VAT + VAT

comment on column job_orders.job_status is 'Phase 1B: สถานะภาพรวม — auto Active→Completed เมื่อ production_status=Delivered (บังคับใน RPC/Server Action ของ Stage ถัดไป ไม่ใช่ trigger)';
comment on column job_orders.next_action is 'Phase 1B (FINAL REQUIREMENT): ข้อความอิสระบอกว่า "ต้องทำอะไรต่อ" แยกจาก production_status ที่บอกแค่ "อยู่ขั้นไหน"';
comment on column job_orders.sales_total is 'Job Selling Price Snapshot — freeze ค่า ณ วันที่ Confirm Job ไม่ผูกกับ Quotation/Invoice แบบ dynamic อีกต่อไป';

alter table job_orders alter column invoice_id drop not null;
-- หมายเหตุ: ตรวจแล้วว่า invoice_id ไม่เคยมี NOT NULL ที่ระดับ DB มาก่อน (ดู supabase/migration_v2.sql) — บรรทัดนี้จึงเป็น no-op ที่ปลอดภัย ใส่ไว้ให้ตรงกับ Spec แบบชัดเจน/กันไว้เผื่ออนาคต

-- Duplicate Job Prevention ชั้นที่ 3 (Database Unique Constraint) — เตรียมไว้ให้ confirm_quotation_to_job()
-- ใน Stage 3 ใช้งาน แม้ยังไม่มี RPC เรียกในตอนนี้ก็ตาม (สร้างพร้อมตารางเพื่อไม่ต้อง ALTER job_orders ซ้ำอีกรอบ)
create unique index if not exists job_orders_quotation_id_unique
  on job_orders(quotation_id)
  where quotation_id is not null;
  -- Quick Job (quotation_id = null) ไม่ถูกกระทบ สร้างได้ไม่จำกัดตามปกติ
