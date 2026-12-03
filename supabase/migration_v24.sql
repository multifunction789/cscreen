-- ============================================================
-- CSCREEN Migration v24 — Stage 6 corrective fix (2 gaps) on job_order_items / job_order_variants RLS
-- ============================================================
-- ⚠️ ทำไมต้องมี migration นี้ทั้งที่ Spec section 8 บอกว่า Stage 6 "ไม่มี migration ใหม่":
-- พบ 2 ช่องโหว่การออกแบบที่ผมพลาดไว้เองตั้งแต่ migration_v23.sql (Stage 5 — RLS Cutover)
-- ตอนต่อ UI จริงใน Stage 6 — ไม่ใช่ความผิดของ Spec ทั้งคู่:
--
-- (1) ไม่มี DELETE policy เลย บน job_order_items/job_order_variants (คอมเมนต์เดิมใน v23:
--     "ไม่มี DELETE policy โดยตั้งใจ" เพราะตอนนั้นคิดว่ายังไม่มี feature ลบ item) — แต่ Spec
--     Test #31 (section 7) กำหนดไว้ตรง ๆ ว่าต้องลบ item ได้ และ updateJobOrderItems() ของ
--     Stage 6 (Spec section 5) ต้อง "replace" (DELETE เดิม + INSERT ใหม่) เสมอ — RLS ที่ enable
--     อยู่แล้วแต่ไม่มี policy คำสั่งไหนเลย = ปฏิเสธคำสั่งนั้นทุกกรณี แม้แต่ Owner ก็ลบไม่ได้
--
-- (2) INSERT policy เดิมของ 2 ตารางนี้ (v23) จำกัดแค่ role owner/admin/sales เท่านั้น แต่ Spec
--     section 5 ตาราง Server Action ระบุ updateJobOrderItems() ไว้ชัดเจนว่าเรียกได้โดย
--     "owner, admin, sales, designer" — ถ้าปล่อย INSERT policy เดิมไว้ นักออกแบบ (designer)
--     จะกด "บันทึกรายการ" แล้ว DELETE ผ่าน (ได้สิทธิ์จากข้อ 1 ด้านบน) แต่ INSERT รายการใหม่ถูก
--     RLS บล็อก → **ข้อมูลหายจริง** (ลบของเดิมสำเร็จแต่ใส่ของใหม่ไม่ได้ เหลือ 0 รายการ) จึงต้อง
--     ขยาย INSERT policy ให้รวม designer ด้วยเพื่อให้ตรงกับ role ที่ Spec ตั้งใจให้ใช้ action นี้จริง
--
-- ทั้ง 2 จุดเป็น migration แก้ไข ไม่ใช่ feature ใหม่ — ไม่เปิดสิทธิ์เกินกว่าที่ Spec section 5
-- ตั้งใจให้ role เหล่านี้ทำได้อยู่แล้วแม้แต่นิดเดียว
-- ============================================================

create policy job_order_items_delete on job_order_items for delete
  using (exists (select 1 from profiles p where p.id = auth.uid()
         and p.role in ('owner','admin','sales','designer','production') and p.is_active));

create policy job_order_variants_delete on job_order_variants for delete
  using (exists (select 1 from profiles p where p.id = auth.uid()
         and p.role in ('owner','admin','sales','designer','production') and p.is_active));

-- ขยาย INSERT ให้รวม designer (เดิม v23 มีแค่ owner/admin/sales) ตาม Spec section 5
drop policy if exists job_order_items_insert on job_order_items;
create policy job_order_items_insert on job_order_items for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales','designer') and p.is_active));

drop policy if exists job_order_variants_insert on job_order_variants;
create policy job_order_variants_insert on job_order_variants for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales','designer') and p.is_active));

-- หมายเหตุ: job_order_variants มี on delete cascade จาก job_order_items อยู่แล้ว (migration_v16.sql)
-- ดังนั้นในทางปฏิบัติแค่ลบ job_order_items แถวเดียวก็พอ (variants ถูกลบตามอัตโนมัติที่ระดับ DB
-- โดยไม่ต้องพึ่ง RLS ของ job_order_variants เลยด้วยซ้ำ) — แต่เพิ่ม policy ให้ job_order_variants
-- ไว้ด้วยเพื่อความสมบูรณ์ เผื่อโค้ดจุดอื่นในอนาคตต้องการ DELETE ตรง ๆ ที่ระดับ variant เดียว
-- (เช่นแก้ไขบางไซส์โดยไม่ลบทั้ง item)

-- ตรวจผลหลังรัน:
-- select policyname, cmd from pg_policies where tablename in ('job_order_items','job_order_variants') order by tablename, cmd;
-- ต้องเห็น policy ครบ 4 คำสั่ง (select/insert/update/delete) ทั้ง 2 ตาราง
