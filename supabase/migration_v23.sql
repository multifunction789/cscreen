-- ============================================================
-- CSCREEN Migration v23 — Phase 1B RLS Cutover: role-based policies (Stage 5)
-- อ้างอิง: CSCREEN-Implementation-Spec-Phase1A-1B.md (Rev.2/FROZEN) 1B-10 (014_enable_rls_role_based.sql, section 1 แถว 46)
--          + ตัวอย่าง Policy pattern ใน section 2 "RLS Policy (Phase 1A/1B)"
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v22.sql เสมอ)
--
-- ⚠️⚠️⚠️ คำเตือนสำคัญที่สุด — Spec เรียกไฟล์นี้ว่า "จุดเสี่ยงที่สุด" ของทั้งแผน (section 6 ขั้นที่ 6) ⚠️⚠️⚠️
-- **ห้ามรันไฟล์นี้บน Production จนกว่าจะยืนยันครบ 2 ข้อนี้ก่อนเสมอ**:
--   1) รัน migration_v11_seed_owner.TEMPLATE.sql (กรอกอีเมลจริงแล้ว) สำเร็จแล้ว — มี Owner อย่างน้อย 1 คนที่ role='owner', is_active=true จริง
--   2) ยืนยันแล้วว่า Owner คนนั้น login เข้าระบบได้จริง (auth.users มีบัญชีนั้นจริง)
-- ถ้ารันไฟล์นี้ **ก่อน** มี Owner ที่ active อยู่จริง → job_orders/job_order_items/job_order_variants/
-- job_status_history/job_files/profiles(update) จะ**ล็อกทุกคนออกพร้อมกันทันที ไม่มีใครเข้าถึงได้เลยแม้แต่คนเดียว**
-- (เพราะ policy ใหม่ทุกอันเช็ก profiles.is_active — ถ้าไม่มีใคร active เลย = ทุกคนถูกบล็อกหมด)
-- ทดสอบใน Staging ก่อนเสมอตามที่ Spec กำชับไว้explicit — ดูรายละเอียดใน STAGE5-DEPLOYMENT-REPORT.md หัวข้อ 0
--
-- ขึ้นกับ: migration_v10 (profiles), migration_v14-18 (ตารางใหม่ทั้งหมด), migration_v13 (brands — RLS ทำไว้แล้วตั้งแต่ Stage 1)
-- ตารางที่แก้ในไฟล์นี้ (ตรงตาม Spec section 1 แถว 46 เป๊ะ): job_orders, job_order_items, job_order_variants,
--   job_status_history, job_files, brands (แค่ยืนยัน ไม่แก้ซ้ำ), profiles
-- **ตารางที่ "ไม่แตะ" ในไฟล์นี้ (ตาม Spec เอง ไม่ได้อยู่ในรายการแถว 46)**: quotations — ยัง using(true) เดิม
--   (เหตุผล: RPC confirm_quotation_to_job() เป็น SECURITY DEFINER bypass RLS อยู่แล้ว ไม่จำเป็นต้องเปลี่ยน
--   และหน้า Quotation เดิมยังไม่ถูกแก้ใน Phase 1B นี้ การเปลี่ยน RLS ของมันจะเสี่ยงกระทบ UI เดิมโดยไม่จำเป็น)
-- Rollback: ดู rollback_v23.sql
-- ============================================================

-- ═══════════════════════════════ job_orders ═══════════════════════════════
drop policy if exists auth_all_job_orders on job_orders;

create policy job_orders_select on job_orders for select
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active));

create policy job_orders_insert on job_orders for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales') and p.is_active));

create policy job_orders_update on job_orders for update
  using (exists (select 1 from profiles p where p.id = auth.uid()
         and p.role in ('owner','admin','sales','designer','production') and p.is_active));
-- ไม่มี DELETE policy โดยตั้งใจ — ไม่มี feature ลบ Job Order ในขอบเขต Phase นี้ (ไม่เปิดสิทธิ์เกินความจำเป็น)

-- ═══════════════════════════════ job_order_items ═══════════════════════════════
-- (แทนที่ deny-all ของ migration_v15.sql — ยังไม่เคยมี policy มาก่อน ไม่ต้อง drop อะไร)
create policy job_order_items_select on job_order_items for select
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active));

create policy job_order_items_insert on job_order_items for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales') and p.is_active));

create policy job_order_items_update on job_order_items for update
  using (exists (select 1 from profiles p where p.id = auth.uid()
         and p.role in ('owner','admin','sales','designer','production') and p.is_active));

-- ═══════════════════════════════ job_order_variants ═══════════════════════════════
create policy job_order_variants_select on job_order_variants for select
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active));

create policy job_order_variants_insert on job_order_variants for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales') and p.is_active));

create policy job_order_variants_update on job_order_variants for update
  using (exists (select 1 from profiles p where p.id = auth.uid()
         and p.role in ('owner','admin','sales','designer','production') and p.is_active));

-- ═══════════════════════════════ job_status_history ═══════════════════════════════
-- อ่านได้ (Activity Timeline, Stage 6) — เขียนผ่าน RPC/Compatibility Trigger เท่านั้น (SECURITY DEFINER bypass RLS
-- อยู่แล้ว) จึง**ไม่เปิด INSERT/UPDATE/DELETE policy ให้ client โดยตรงเลย** ตามที่ migration_v17.sql ออกแบบไว้แต่แรก
create policy job_status_history_select on job_status_history for select
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active));

-- ═══════════════════════════════ job_files ═══════════════════════════════
-- หมายเหตุแก้ไขจากคอมเมนต์เดิมใน migration_v18.sql (Stage 2) ที่เขียนไว้ว่า "Policy จะเพิ่มพร้อม Stage 6" —
-- ตรวจ Spec section 1 แถว 46 ใหม่ พบว่า job_files ถูกระบุชัดเจนว่าอยู่ใน 014_enable_rls_role_based.sql (=Stage 5)
-- จริง จึงเพิ่ม Policy ให้ตาม Spec ในรอบนี้ (รายละเอียดอยู่ใน STAGE5-DEPLOYMENT-REPORT.md หัวข้อ 8)
create policy job_files_select on job_files for select
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active));

create policy job_files_insert on job_files for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales','designer','production') and p.is_active));
-- ไม่มี UPDATE/DELETE policy โดยตั้งใจ — ไฟล์ถูกแทนที่ด้วยการอัปโหลดใหม่ ไม่ใช่แก้ไข record เดิม

-- ═══════════════════════════════ brands ═══════════════════════════════
-- ยืนยันเฉยๆ ไม่แก้ซ้ำ — Role-based RLS ของ brands ทำไว้ตั้งแต่ migration_v13.sql (Stage 1) แล้ว:
--   brands_select_active_users (read = ทุก active user), brands_write_owner_admin (write = owner/admin เท่านั้น)
-- ไม่มีคำสั่งใดในไฟล์นี้แตะ brands — แสดงไว้เพื่อให้ครบตามรายการ Spec section 1 แถว 46 เท่านั้น

-- ═══════════════════════════════ profiles ═══════════════════════════════
-- เดิมมีแค่ profiles_select_own (อ่านแถวตัวเองเท่านั้น, ไม่มี update policy เลยตั้งแต่ Stage 1) — เพิ่ม 2 policy ใหม่
-- เพื่อให้ Owner/Admin จัดการผู้ใช้ได้จริง (รองรับ listProfiles()/updateRole() ของ Stage 6 ที่ยังไม่สร้าง)
--
-- **สำคัญ**: ห้ามเขียน policy ของ profiles แบบ subquery `profiles` ใน `profiles` โดยตรง (เช่น
-- `exists (select 1 from profiles p2 where p2.id = auth.uid() and p2.role in (...))`) — ทดสอบแล้วจริงว่า Postgres
-- โยน `infinite recursion detected in policy for relation "profiles"` ทันที (เป็น known gotcha มาตรฐานของ RLS
-- self-referencing table: การ query profiles จะ trigger policy ของ profiles เองอีกรอบ วนไม่รู้จบ) และที่ร้ายกว่านั้น
-- error นี้ลามไปกระทบ**ทุกตารางอื่นที่ subquery profiles ด้วย** (job_orders/job_order_items/ฯลฯ) เพราะการ query
-- profiles จากตารางไหนก็ตามต้อง evaluate policy ของ profiles เสมอ — แก้ด้วยการห่อเงื่อนไขไว้ในฟังก์ชัน
-- SECURITY DEFINER แทน (หลักการเดียวกับ next_number()/confirm_quotation_to_job() — query ภายในฟังก์ชัน
-- SECURITY DEFINER bypass RLS ของผู้เรียกได้ จึงไม่วนซ้ำ) — ยืนยันด้วย Test Group A-C ในรอบทดสอบนี้
create or replace function is_active_owner_or_admin()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role in ('owner','admin') and is_active
  );
$$;

comment on function is_active_owner_or_admin() is
  'Phase 1B Stage 5: Helper สำหรับ RLS policy ของ profiles เท่านั้น — ต้องเป็น SECURITY DEFINER เพื่อเลี่ยง infinite recursion จากการที่ policy ของ profiles query profiles ตัวเอง';

revoke all on function is_active_owner_or_admin() from public;
grant execute on function is_active_owner_or_admin() to authenticated;

create policy profiles_select_admin_all on profiles for select
  using (is_active_owner_or_admin());

create policy profiles_update_admin_only on profiles for update
  using (is_active_owner_or_admin());
-- role='sales' (หรือ role อื่นที่ไม่ใช่ owner/admin) เรียก updateProfileRole() ตรง ๆ → ไม่มี policy ไหนอนุญาต → ถูกปฏิเสธ (Test #2)
-- ไม่เพิ่ม self-update policy (เช่นแก้ full_name ตัวเอง) เพราะยังไม่มี Feature นี้ในขอบเขต Phase 1A/1B — เปิดทีหลังตอนจำเป็นจริง
