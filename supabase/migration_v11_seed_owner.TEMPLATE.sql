-- ============================================================
-- CSCREEN Migration v11 — Phase 1A Foundation: Seed Named Owner
-- ============================================================
-- ⚠️⚠️⚠️ ห้ามรันไฟล์นี้จนกว่าจะแทนที่ '<<OWNER_EMAIL_HERE>>' ด้านล่างด้วยอีเมลจริง
--        ที่ใช้ Login เข้าระบบ CSCREEN (Supabase Auth) ของเจ้าของร้าน
--        แล้วบันทึกไฟล์เป็นชื่อ migration_v11.sql (ตัดคำว่า .TEMPLATE ออก) ก่อนรัน
--
-- ทำงานเฉพาะบัญชีที่ระบุ email ตรงเท่านั้น — ไม่ auto-elevate ผู้ใช้อื่นใด ๆ ทั้งสิ้น
-- ต้องมีบัญชีนั้น login เข้าระบบ (มีแถวใน auth.users) มาก่อนอย่างน้อย 1 ครั้ง — migration_v10.sql
-- จะสร้างแถว profiles (role=sales, is_active=false) ให้อัตโนมัติผ่าน trigger อยู่แล้ว
-- ไฟล์นี้แค่ "เลื่อนขั้น" บัญชีนั้นเป็น Owner + Activate เท่านั้น
-- ============================================================

do $$
declare
  v_owner_email text := '<<OWNER_EMAIL_HERE>>';
  v_owner_id    uuid;
begin
  select id into v_owner_id from auth.users where email = v_owner_email;

  if v_owner_id is null then
    raise exception
      'ไม่พบผู้ใช้ที่มี email = % ใน auth.users — ต้อง Login เข้าระบบอย่างน้อย 1 ครั้งก่อนรัน migration นี้ (ตรวจ email ให้ตรงตัวพิมพ์เล็ก-ใหญ่ด้วย)',
      v_owner_email;
  end if;

  insert into profiles (id, full_name, role, is_active)
  values (v_owner_id, 'Owner', 'owner', true)
  on conflict (id) do update
    set role = 'owner', is_active = true, updated_at = now();

  raise notice 'ตั้ง % (id: %) เป็น Owner (role=owner, is_active=true) เรียบร้อย', v_owner_email, v_owner_id;
end $$;

-- ตรวจผลหลังรัน:
-- select id, full_name, role, is_active from profiles where role = 'owner';
-- ต้องเห็นแค่ 1 แถวเท่านั้น (บัญชีที่ระบุ) ผู้ใช้อื่นทั้งหมดต้องยังเป็น role='sales', is_active=false
