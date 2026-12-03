-- ============================================================
-- CSCREEN Migration v19 — Phase 1B Schema: ALTER quotations (Stage 2)
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v13.sql เสมอ — ต้องมี brands ก่อน)
-- ขึ้นกับ: migration_v13.sql (brands ต้องมีอยู่แล้ว — FK อ้างถึง)
-- ผลกระทบต่อระบบเดิม: ไม่มี — เพิ่มคอลัมน์ใหม่ 2 คอลัมน์เท่านั้น เป็น nullable ทั้งคู่ ไม่มี default ที่กระทบแถวเดิม
--   หน้า Quotation เดิมไม่ถูกแก้ ไม่รู้จักคอลัมน์ใหม่ ทำงานเหมือนเดิมทุกประการ
--   status เดิม (รออนุมัติ/อนุมัติแล้ว/แปลงเป็น Invoice/ปฏิเสธ) "ไม่ถูกแตะ" ในไฟล์นี้ — ค่า 'Confirmed' ใหม่
--   (สำหรับปุ่ม "ยืนยันรับงาน") จะถูกใช้จริงตอน RPC confirm_quotation_to_job() ใน Stage 3 เท่านั้น ไม่ใช่ตอนนี้
-- Rollback: ดู rollback_v19.sql
-- ============================================================

alter table quotations add column if not exists brand_id uuid references brands(id) on delete set null;
alter table quotations add column if not exists due_date date;

comment on column quotations.due_date is
  'Phase 1B: กำหนดส่งที่จะถูก copy ไปยัง job_orders.due_date ตอน Confirm Job (Stage 3) — แยกจาก quotations.valid_until (วันหมดอายุใบเสนอราคา)';
