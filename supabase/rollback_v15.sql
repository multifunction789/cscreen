-- Rollback สำหรับ migration_v15.sql — ปลอดภัย ยังไม่มีข้อมูล/ผู้ใช้ตัวไหนแตะตารางนี้
drop table if exists job_order_items;
