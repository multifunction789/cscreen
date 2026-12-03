-- READ ONLY. Run on a backup/staging first, then production to inspect readiness.
-- Missing columns/functions are evidence of unapplied prerequisites, not permission
-- to replay every migration blindly. No customer names or credentials are returned.
begin transaction read only;
select table_name, column_name, data_type
from information_schema.columns
where table_schema='public' and table_name in
 ('profiles','job_orders','job_order_items','job_order_variants','receipts','transactions','materials','stock_in','stock_movements')
order by table_name, ordinal_position;

select routine_name from information_schema.routines
where routine_schema='public' and routine_name in
 ('next_number','create_job_from_invoice','update_job_workflow','replace_job_items',
  'create_invoice_receipt','settle_receipt','receive_material','move_job_material',
  'link_job_invoice','promote_legacy_job') order by routine_name;

select invoice_id, count(*) as linked_jobs
from public.job_orders where invoice_id is not null
group by invoice_id having count(*) > 1;

select count(*) as jobs_without_delivery_date from public.job_orders where due_date is null;

select count(*) as invoices_with_receipts_exceeding_total
from (select i.id from public.invoices i join public.receipts r on r.invoice_id=i.id
group by i.id,i.total having sum(r.total)>i.total) discrepancies;

select tablename, policyname, cmd, roles from pg_policies
where schemaname='public' and tablename in
 ('job_orders','job_order_items','job_order_variants','receipts','transactions','materials','stock_in','stock_movements')
order by tablename,policyname;
rollback;
