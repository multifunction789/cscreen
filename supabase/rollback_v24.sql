-- Rollback สำหรับ migration_v24.sql — คืนสภาพ RLS ของ job_order_items/job_order_variants
-- กลับไปเป็นแบบ migration_v23.sql เป๊ะ (ก่อนมี migration_v24)

drop policy if exists job_order_items_delete on job_order_items;
drop policy if exists job_order_variants_delete on job_order_variants;

drop policy if exists job_order_items_insert on job_order_items;
create policy job_order_items_insert on job_order_items for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales') and p.is_active));

drop policy if exists job_order_variants_insert on job_order_variants;
create policy job_order_variants_insert on job_order_variants for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales') and p.is_active));
