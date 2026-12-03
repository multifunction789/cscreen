-- Rollback สำหรับ migration_v10.sql — ใช้เฉพาะกรณีจำเป็นจริง ๆ เท่านั้น
-- ปลอดภัย: ตารางนี้เพิ่งสร้าง ยังไม่มีระบบอื่นอ้างอิงถึง (ไม่มี FK จากตารางเดิมมาที่ profiles)
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists trg_profiles_touch_updated_at on profiles;
drop function if exists handle_new_auth_user();
drop function if exists touch_updated_at();
drop table if exists profiles;
