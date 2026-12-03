-- Rollback สำหรับ migration_v20.sql — ปลอดภัย ยังไม่มี UI/Server Action ตัวไหนเรียก RPC นี้
-- หมายเหตุ: DROP FUNCTION เท่านั้น ไม่แตะข้อมูลใด ๆ ที่อาจถูกสร้างไปแล้วจากการเรียก RPC นี้จริง
-- (job_orders/job_order_items/job_order_variants/job_status_history ที่เกิดจาก RPC นี้ต้องลบเองแยกถ้าต้องการ
--  ไม่ได้ลบอัตโนมัติพร้อม rollback นี้ เพราะเป็นข้อมูลธุรกิจจริง ไม่ใช่ schema)
drop function if exists confirm_quotation_to_job(uuid);
