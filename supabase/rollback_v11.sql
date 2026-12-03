-- Rollback สำหรับ migration_v11.sql — คืน Owner ทั้ง 2 บัญชีที่ seed ไว้กลับเป็น sales/inactive (ไม่ลบแถวโปรไฟล์ทิ้ง)
update profiles
set role = 'sales', is_active = false, updated_at = now()
where id in (
  select id from auth.users where email in ('multifunction789@gmail.com', 'cscreen6395@gmail.com')
);
