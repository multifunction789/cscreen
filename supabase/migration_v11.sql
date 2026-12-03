-- ============================================================
-- CSCREEN Migration v11 — Phase 1A Foundation: Seed Named Owner(s)
-- ============================================================
-- อีเมลที่ผู้ใช้ระบุให้เป็น Owner: multifunction789@gmail.com, cscreen6395@gmail.com (ยืนยันจากผู้ใช้ตรง ๆ)
--
-- ทำงานเฉพาะ 2 บัญชีที่ระบุ email ตรงเท่านั้น — ไม่ auto-elevate ผู้ใช้อื่นใด ๆ ทั้งสิ้น
-- ทั้ง 2 บัญชีต้องเคย login เข้าระบบ (มีแถวใน auth.users) มาก่อนอย่างน้อย 1 ครั้ง — migration_v10.sql
-- จะสร้างแถว profiles (role=sales, is_active=false) ให้อัตโนมัติผ่าน trigger อยู่แล้ว
-- ไฟล์นี้แค่ "เลื่อนขั้น" บัญชีทั้งสองเป็น Owner + Activate เท่านั้น
--
-- ถ้าอีเมลใดอีเมลหนึ่งยังไม่เคย Login เข้าระบบ (ไม่มีแถวใน auth.users) → migration ทั้งไฟล์ล้มเหลวทันที
-- ไม่ตั้ง Owner บางส่วนแบบเงียบ ๆ (all-or-nothing) — ต้องแก้ให้ครบก่อนรันใหม่
-- ============================================================

do $$
declare
  v_owner_emails text[] := array['multifunction789@gmail.com', 'cscreen6395@gmail.com'];
  v_email        text;
  v_owner_id     uuid;
begin
  foreach v_email in array v_owner_emails
  loop
    select id into v_owner_id from auth.users where email = v_email;

    if v_owner_id is null then
      raise exception
        'ไม่พบผู้ใช้ที่มี email = % ใน auth.users — ต้อง Login เข้าระบบอย่างน้อย 1 ครั้งก่อนรัน migration นี้ (ตรวจ email ให้ตรงตัวพิมพ์เล็ก-ใหญ่ด้วย) — ยกเลิกทั้ง migration ไม่ตั้ง Owner บางส่วน',
        v_email;
    end if;

    insert into profiles (id, full_name, role, is_active)
    values (v_owner_id, 'Owner', 'owner', true)
    on conflict (id) do update
      set role = 'owner', is_active = true, updated_at = now();

    raise notice 'ตั้ง % (id: %) เป็น Owner (role=owner, is_active=true) เรียบร้อย', v_email, v_owner_id;
  end loop;
end $$;

-- ตรวจผลหลังรัน:
-- select id, full_name, role, is_active from profiles where role = 'owner';
-- ต้องเห็นแค่ 2 แถวเท่านั้น (multifunction789@gmail.com, cscreen6395@gmail.com) ผู้ใช้อื่นทั้งหมดต้องยังเป็น role='sales', is_active=false
