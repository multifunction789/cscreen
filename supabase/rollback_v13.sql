-- Rollback สำหรับ migration_v13.sql — ปลอดภัย ยังไม่มีหน้าเดิมหน้าไหนอ่าน/เขียนตารางนี้
drop policy if exists brands_write_owner_admin on brands;
drop policy if exists brands_select_active_users on brands;
drop table if exists brands;
