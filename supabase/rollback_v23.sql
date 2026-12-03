-- Rollback สำหรับ migration_v23.sql — คืน RLS กลับไปเหมือนก่อน Stage 5 ทันที ไม่เสียข้อมูล (ตามที่ Spec section 6
-- ยืนยันไว้ว่า "rollback คือ disable RLS policy ใหม่กลับไปใช้ของเดิมได้ทันทีโดยไม่เสียข้อมูล")
-- ใช้กรณีฉุกเฉิน: Owner/ผู้ใช้ที่ active ถูกล็อกออกโดยไม่คาดคิดหลังรัน migration_v23.sql

-- job_orders: คืน policy เดิม (using(true) — อนุญาต authenticated ทุกคนเหมือนก่อน Stage 5)
drop policy if exists job_orders_select on job_orders;
drop policy if exists job_orders_insert on job_orders;
drop policy if exists job_orders_update on job_orders;
create policy auth_all_job_orders on job_orders
  for all to authenticated using (true) with check (true);

-- job_order_items / job_order_variants / job_status_history / job_files: กลับไป deny-all (ไม่มี policy)
-- เหมือนก่อน Stage 5 — ยังไม่มีใครใช้ตารางเหล่านี้ผ่าน client จริงอยู่ดี (Stage 6 ยังไม่ deploy)
drop policy if exists job_order_items_select on job_order_items;
drop policy if exists job_order_items_insert on job_order_items;
drop policy if exists job_order_items_update on job_order_items;

drop policy if exists job_order_variants_select on job_order_variants;
drop policy if exists job_order_variants_insert on job_order_variants;
drop policy if exists job_order_variants_update on job_order_variants;

drop policy if exists job_status_history_select on job_status_history;

drop policy if exists job_files_select on job_files;
drop policy if exists job_files_insert on job_files;

-- brands: ไม่ถูกแตะโดย migration_v23.sql เลย จึงไม่ต้อง rollback อะไร

-- profiles: ลบ 2 policy ใหม่ + helper function กลับไปเหลือแค่ profiles_select_own เหมือนเดิม
drop policy if exists profiles_select_admin_all on profiles;
drop policy if exists profiles_update_admin_only on profiles;
drop function if exists is_active_owner_or_admin();
