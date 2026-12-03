-- Rollback สำหรับ migration_v14.sql — ปลอดภัย: คอลัมน์ใหม่ทั้งหมดไม่มีอะไรอื่นอ้างอิงถึง (ยังไม่มี RPC/UI ใช้งาน)
-- หมายเหตุ: การ DROP COLUMN จะทิ้งข้อมูลในคอลัมน์นั้นถาวร — ปลอดภัยเพราะทุกคอลัมน์เพิ่งถูกเติม default ใน
-- migration_v14 เอง ยังไม่มีใครกรอกข้อมูลจริงเพิ่มเข้าไป (ไม่มี UI/RPC ตัวไหนเขียนคอลัมน์เหล่านี้ในทุก Stage ก่อนหน้า)

drop index if exists job_orders_quotation_id_unique;

alter table job_orders drop column if exists sales_total;
alter table job_orders drop column if exists vat_amount;
alter table job_orders drop column if exists sales_amount;
alter table job_orders drop column if exists discount;
alter table job_orders drop column if exists sales_subtotal;
alter table job_orders drop column if exists problem_note;
alter table job_orders drop column if exists artwork_due_date;
alter table job_orders drop column if exists is_urgent;
alter table job_orders drop column if exists created_by;
alter table job_orders drop column if exists brand_id;
alter table job_orders drop column if exists assigned_to;
alter table job_orders drop column if exists quotation_id;
alter table job_orders drop column if exists next_action;
alter table job_orders drop column if exists production_status;
alter table job_orders drop column if exists artwork_status;
alter table job_orders drop column if exists payment_status;
alter table job_orders drop column if exists job_status;

-- ไม่คืน invoice_id กลับเป็น NOT NULL เพราะไม่เคยเป็น NOT NULL มาก่อน migration_v14 (ตรวจยืนยันแล้ว)
