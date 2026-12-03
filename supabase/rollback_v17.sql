-- Rollback สำหรับ migration_v17.sql — ปลอดภัย ยังไม่มีข้อมูล/ผู้ใช้ตัวไหนแตะตารางนี้
drop table if exists job_status_history;
