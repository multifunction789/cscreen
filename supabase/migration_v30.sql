-- Production also has the generic policy name below, alongside auth_all_*.
-- Permissive policies are ORed; leaving it enabled bypasses RPC-only writes.
begin;
drop policy if exists allow_authenticated on job_orders;
drop policy if exists allow_authenticated on materials;
drop policy if exists allow_authenticated on stock_in;
-- Existing browser CRUD elsewhere still uses its original policy. Require an
-- active account in addition, including when a user holds an old valid JWT.
do $$ declare t text; begin
  foreach t in array array['customers','suppliers','materials','stock_in','job_orders',
    'quotations','invoices','receipts','transactions','cost_items','settings'] loop
    execute format('create policy active_account_required on %I as restrictive for all to authenticated using (exists(select 1 from profiles p where p.id=auth.uid() and p.is_active)) with check (exists(select 1 from profiles p where p.id=auth.uid() and p.is_active))',t);
  end loop;
end $$;
commit;
