-- Rollback สำหรับ migration_v19.sql — ปลอดภัย ไม่มีหน้าเดิมหน้าไหนอ่าน/เขียนคอลัมน์ใหม่ 2 คอลัมน์นี้
alter table quotations drop column if exists due_date;
alter table quotations drop column if exists brand_id;
