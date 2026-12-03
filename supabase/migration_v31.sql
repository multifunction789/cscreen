-- Policies alone do not protect tables when RLS was disabled in the legacy DB.
-- v30 establishes the active-account restriction and v23-v27 the workflow rules.
begin;
do $$ declare t text; begin
  foreach t in array array['customers','suppliers','materials','stock_in','job_orders',
    'quotations','invoices','receipts','transactions','cost_items','settings'] loop
    execute format('alter table %I enable row level security',t);
  end loop;
end $$;
commit;
