-- Workflow repair. Requires v10-v24. Apply as one transaction after backup and
-- rehearsal. Preserve historical duplicate invoice links without permitting new ones.
begin;

alter table job_orders add column if not exists revision integer not null default 0;
alter table job_order_items add column if not exists quantity numeric not null default 0 check (quantity >= 0);
alter table job_order_items add column if not exists unit text not null default 'ชิ้น';
alter table job_order_items add column if not exists source_data jsonb;
alter table job_order_items add column if not exists production_details jsonb;
alter table job_orders add column if not exists legacy_invoice_duplicate boolean not null default false;
update job_orders set legacy_invoice_duplicate=true where invoice_id in
  (select invoice_id from job_orders where invoice_id is not null group by invoice_id having count(*)>1);
create unique index if not exists job_orders_invoice_id_unique on job_orders(invoice_id)
  where invoice_id is not null and not legacy_invoice_duplicate;

create or replace function workflow_role(p_roles text[])
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare r text;
begin
  select role into r from profiles where id = auth.uid() and is_active;
  if r is null or not (r = any(p_roles)) then
    raise exception 'ไม่มีสิทธิ์ดำเนินการ หรือบัญชียังไม่เปิดใช้งาน' using errcode = '42501';
  end if;
  return r;
end $$;
revoke all on function workflow_role(text[]) from public;

-- Protect every writer (including older browser clients). History is written by
-- a trigger in the SAME transaction, never as a second browser request.
drop trigger if exists trg_sync_legacy_status_to_v2 on job_orders;
create or replace function guard_job_workflow()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare r text;
begin
  r := workflow_role(array['owner','admin','sales','designer','production','accounting']);
  if tg_op='INSERT' then
    new.legacy_invoice_duplicate := false;
  elsif new.legacy_invoice_duplicate is distinct from old.legacy_invoice_duplicate then
    raise exception 'ไม่สามารถเปลี่ยนเครื่องหมายเอกสารซ้ำเดิม';
  end if;
  if new.invoice_id is not null and (tg_op='INSERT' or new.invoice_id is distinct from old.invoice_id) then
    perform 1 from invoices where id=new.invoice_id for update;
    if exists(select 1 from job_orders where invoice_id=new.invoice_id and id<>new.id) then
      raise exception 'ใบแจ้งหนี้นี้มีใบงานแล้ว กรุณาเปิดใบงานเดิม';
    end if;
  end if;
  if tg_op = 'INSERT' then
    if r not in ('owner','admin','sales') then raise exception 'ไม่มีสิทธิ์สร้างใบงาน'; end if;
    new.created_by := auth.uid();
    new.job_status := 'Active';
    new.artwork_status := 'Not Started';
    new.production_status := 'Waiting';
    new.payment_status := 'Unpaid';
  else
    if old.job_status in ('Completed','Cancelled') and
       (to_jsonb(new) - array['payment_status','invoice_id','revision']) is distinct from
       (to_jsonb(old) - array['payment_status','invoice_id','revision']) then
      raise exception 'งานปิดแล้ว ไม่สามารถแก้ไขได้';
    end if;
    if new.payment_status is distinct from old.payment_status and r not in ('owner','admin','accounting') then raise exception 'ไม่มีสิทธิ์แก้สถานะชำระเงิน'; end if;
    if new.artwork_status is distinct from old.artwork_status and r not in ('owner','admin','designer') then raise exception 'ไม่มีสิทธิ์แก้สถานะออกแบบ'; end if;
    if new.production_status is distinct from old.production_status and r not in ('owner','admin','production') then raise exception 'ไม่มีสิทธิ์แก้สถานะผลิต'; end if;
    if new.job_status is distinct from old.job_status and r not in ('owner','admin') then raise exception 'ไม่มีสิทธิ์ปิดหรือพักงาน'; end if;
    if new.status is distinct from old.status then raise exception 'กรุณาเปลี่ยนสถานะผ่านหน้าใบงานหรือติดตามงานใหม่'; end if;
    new.revision := old.revision + 1;
  end if;
  if new.assigned_to is not null and not exists(select 1 from profiles where id=new.assigned_to and is_active) then raise exception 'ผู้รับผิดชอบยังไม่เปิดใช้งาน'; end if;
  if tg_op = 'UPDATE' and new.production_status is distinct from old.production_status then
    if new.job_status = 'On Hold' then raise exception 'กรุณายกเลิกพักงานก่อนเริ่มขั้นผลิต'; end if;
    if new.production_status in ('In Production','QC','Ready to Deliver','Delivered') then
      if new.due_date is null or new.assigned_to is null then raise exception 'กรุณาระบุวันส่งและผู้รับผิดชอบก่อนผลิต'; end if;
      if new.artwork_status <> 'Approved' then raise exception 'กรุณายืนยันอนุมัติแบบก่อนผลิต'; end if;
    end if;
    if new.production_status='Delivered' and old.production_status <> 'Ready to Deliver' then raise exception 'งานต้องพร้อมส่งก่อนยืนยันส่งมอบ'; end if;
    if new.production_status='Delivered' then new.job_status := 'Completed'; end if;
  end if;
  if new.job_status='Completed' and new.production_status <> 'Delivered' then raise exception 'กรุณาส่งมอบงานก่อนปิดงาน'; end if;
  -- Compatibility projection for existing read-only reports; never use this
  -- single status to infer payment or artwork state again.
  new.status := case
    when new.job_status='Cancelled' then 'ยกเลิก'
    when new.job_status='On Hold' then 'พักงาน'
    when new.production_status='Delivered' then 'ส่งงานแล้ว'
    when new.production_status='Ready to Deliver' then 'แพ็คพร้อมส่ง'
    when new.production_status='QC' then 'ตรวจคุณภาพ'
    when new.production_status='In Production' then 'กำลังสกรีน'
    when new.production_status='Preparing' then 'รอทำไฟล์'
    when new.artwork_status <> 'Approved' then 'รอออกแบบ'
    else 'รอทำไฟล์' end;
  return new;
end $$;
create trigger trg_guard_job_workflow before insert or update on job_orders for each row execute function guard_job_workflow();

create or replace function log_job_workflow()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare f text;
begin
  if tg_op='INSERT' then
    insert into job_status_history(job_order_id,field_changed,new_value,changed_by)
      values(new.id,'job_status',new.job_status,auth.uid());
  else
    foreach f in array array['job_status','artwork_status','production_status','payment_status','next_action','due_date','artwork_due_date','assigned_to','problem_note','is_urgent','revision'] loop
      if (to_jsonb(old)->f) is distinct from (to_jsonb(new)->f) and f <> 'revision' then
        insert into job_status_history(job_order_id,field_changed,previous_value,new_value,changed_by)
          values(new.id,f,to_jsonb(old)->>f,to_jsonb(new)->>f,auth.uid());
      end if;
    end loop;
  end if;
  return new;
end $$;
create trigger trg_log_job_workflow after insert or update on job_orders for each row execute function log_job_workflow();
revoke all on function guard_job_workflow(), log_job_workflow() from public;

create or replace function update_job_workflow(p_job_id uuid,p_patch jsonb,p_revision integer)
returns job_orders language plpgsql security definer set search_path=public,pg_temp as $$
declare j job_orders; r text; k text;
begin
  r := workflow_role(array['owner','admin','sales','designer','production']);
  select * into j from job_orders where id=p_job_id for update;
  if not found then raise exception 'ไม่พบใบงาน'; end if;
  if p_revision is null or j.revision <> p_revision then raise exception 'ข้อมูลถูกแก้ไขแล้ว กรุณาโหลดใหม่ก่อนบันทึก'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('job_status','artwork_status','production_status','next_action','due_date','artwork_due_date','assigned_to','problem_note','is_urgent') then raise exception 'ไม่อนุญาตให้แก้ข้อมูลนี้: %',k; end if;
    if k in ('due_date','artwork_due_date','assigned_to','is_urgent') and r not in ('owner','admin','sales') then raise exception 'ไม่มีสิทธิ์จัดแผนงาน'; end if;
  end loop;
  update job_orders set
    job_status=case when p_patch?'job_status' then p_patch->>'job_status' else job_status end,
    artwork_status=case when p_patch?'artwork_status' then p_patch->>'artwork_status' else artwork_status end,
    production_status=case when p_patch?'production_status' then p_patch->>'production_status' else production_status end,
    next_action=case when p_patch?'next_action' then nullif(p_patch->>'next_action','') else next_action end,
    problem_note=case when p_patch?'problem_note' then nullif(p_patch->>'problem_note','') else problem_note end,
    due_date=case when p_patch?'due_date' then nullif(p_patch->>'due_date','')::date else due_date end,
    artwork_due_date=case when p_patch?'artwork_due_date' then nullif(p_patch->>'artwork_due_date','')::date else artwork_due_date end,
    assigned_to=case when p_patch?'assigned_to' then nullif(p_patch->>'assigned_to','')::uuid else assigned_to end,
    is_urgent=case when p_patch?'is_urgent' then (p_patch->>'is_urgent')::boolean else is_urgent end
  where id=p_job_id returning * into j;
  return j;
end $$;
revoke all on function update_job_workflow(uuid,jsonb,integer) from public;
grant execute on function update_job_workflow(uuid,jsonb,integer) to authenticated;

-- Atomic replacement. Raw source metadata survives edits and historic JSON is
-- preserved on job_orders; legacy snapshots are intentionally not overwritten.
create or replace function replace_job_items(p_job_id uuid,p_items jsonb,p_revision integer)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare j job_orders; it jsonb; v jsonb; iid uuid; n integer := 0; total_qty numeric;
begin
  perform workflow_role(array['owner','admin','sales','designer']);
  select * into j from job_orders where id=p_job_id for update;
  if not found then raise exception 'ไม่พบใบงาน'; end if;
  if j.job_status in ('Completed','Cancelled') then raise exception 'งานปิดแล้ว'; end if;
  if j.items->>'type'='size_matrix' then raise exception 'รายการเดิมเก็บเป็นข้อมูลอ้างอิง ไม่สามารถเขียนทับได้'; end if;
  if p_revision is null or j.revision <> p_revision then raise exception 'ข้อมูลถูกแก้ไขแล้ว กรุณาโหลดใหม่ก่อนบันทึก'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 then raise exception 'ต้องมีรายการสินค้า'; end if;
  delete from job_order_items where job_order_id=p_job_id;
  for it in select value from jsonb_array_elements(p_items) loop
    if nullif(trim(it->>'style_name'),'') is null then raise exception 'กรุณาระบุชื่อรายการ'; end if;
    if jsonb_typeof(it->'variants') is distinct from 'array' then raise exception 'ข้อมูลไซส์ไม่ถูกต้อง'; end if;
    total_qty := coalesce((it->>'quantity')::numeric,0);
    if total_qty < 0 or total_qty::text in ('NaN','Infinity','-Infinity') then raise exception 'จำนวนไม่ถูกต้อง'; end if;
    if (it->>'unit_price')::numeric < 0 or (it->>'color_count')::integer < 0 then raise exception 'ราคา/จำนวนสีไม่ถูกต้อง'; end if;
    if jsonb_array_length(it->'variants') > 0 then
      select sum((value->>'qty')::numeric) into total_qty from jsonb_array_elements(it->'variants');
    end if;
    if total_qty <= 0 or total_qty is null then raise exception 'กรุณาระบุจำนวน'; end if;
    insert into job_order_items(job_order_id,seq,style_name,fabric_type,shirt_color,screen_color,technique,print_position,color_count,unit_price,note,quantity,unit,source_data,production_details)
    values(p_job_id,n,it->>'style_name',coalesce(it->>'fabric_type',it->'production'->>'fabric_type'),coalesce(it->>'shirt_color',it->'production'->>'shirt_color'),coalesce(it->>'screen_color',it->'production'->>'screen_color'),coalesce(it->>'technique',it->'production'->>'technique'),coalesce(it->>'print_position',it->'production'->>'print_position'),(it->>'color_count')::integer,(it->>'unit_price')::numeric,it->>'note',total_qty,coalesce(nullif(it->>'unit',''),'ชิ้น'),it->'source_data',it->'production_details') returning id into iid;
    if exists(select 1 from jsonb_array_elements(it->'variants') group by trim(value->>'size_label') having count(*)>1) then raise exception 'ไซส์ซ้ำ'; end if;
    for v in select value from jsonb_array_elements(it->'variants') loop
      if nullif(trim(v->>'size_label'),'') is null or (v->>'qty')::numeric < 0 or (v->>'qty')::numeric <> trunc((v->>'qty')::numeric) then raise exception 'จำนวน/ไซส์ไม่ถูกต้อง'; end if;
      insert into job_order_variants(job_order_item_id,size_label,qty) values(iid,trim(v->>'size_label'),(v->>'qty')::integer);
    end loop;
    n:=n+1;
  end loop;
  update job_orders set revision=revision+1 where id=p_job_id returning revision into n;
  insert into job_status_history(job_order_id,field_changed,new_value,changed_by) values(p_job_id,'items',jsonb_array_length(p_items)::text || ' รายการ',auth.uid());
  return n;
end $$;
revoke all on function replace_job_items(uuid,jsonb,integer) from public;
grant execute on function replace_job_items(uuid,jsonb,integer) to authenticated;

-- All item mutations go through the transactional function.
drop policy if exists job_order_items_insert on job_order_items;
drop policy if exists job_order_items_update on job_order_items;
drop policy if exists job_order_items_delete on job_order_items;
drop policy if exists job_order_variants_insert on job_order_variants;
drop policy if exists job_order_variants_update on job_order_variants;
drop policy if exists job_order_variants_delete on job_order_variants;
-- Status, plan, invoice links and item revision updates must use the guarded
-- RPC entry points, rather than bypass their validation with a REST UPDATE.
drop policy if exists job_orders_update on job_orders;

create or replace function create_job_from_invoice(p_invoice_id uuid,p_due_date date default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare inv invoices; j job_orders; jid uuid; iid uuid; it jsonb; sz record; n integer:=0; q numeric;
begin
  perform workflow_role(array['owner','admin','sales']);
  select * into inv from invoices where id=p_invoice_id for update;
  if not found then raise exception 'ไม่พบใบแจ้งหนี้'; end if;
  -- Match the quotation lock order used by quotation conversion. The shared
  -- lock stops the two conversion entry points creating independent jobs.
  if inv.quotation_id is not null then perform 1 from quotations where id=inv.quotation_id for update; end if;
  if (select count(*) from job_orders where invoice_id=inv.id)>1 then
    raise exception 'ใบแจ้งหนี้นี้มีใบงานเดิมหลายใบ กรุณาเลือกใบงานจากรายการ';
  end if;
  select * into j from job_orders where invoice_id=inv.id limit 1;
  if found then return j.id; end if;
  if inv.quotation_id is not null then
    select * into j from job_orders where quotation_id=inv.quotation_id for update;
    if found then
      if j.invoice_id is not null then raise exception 'ใบเสนอราคานี้มีใบงานผูกใบแจ้งหนี้อื่นแล้ว'; end if;
      if j.customer_id is distinct from inv.customer_id then raise exception 'ลูกค้าในใบงานและใบแจ้งหนี้ไม่ตรงกัน'; end if;
      update job_orders set invoice_id=inv.id where id=j.id;
      return j.id;
    end if;
  end if;
  if inv.customer_id is null then raise exception 'กรุณาระบุลูกค้าในใบแจ้งหนี้'; end if;
  if jsonb_typeof(inv.items) is distinct from 'array' or jsonb_array_length(inv.items)=0 then raise exception 'ใบแจ้งหนี้ไม่มีรายการ'; end if;
  insert into job_orders(code,customer_id,invoice_id,quotation_id,item_desc,due_date,note,job_status,artwork_status,production_status,sales_subtotal,discount,sales_amount,vat_amount,sales_total,total)
  values(next_number('JOB',to_char(now() at time zone 'Asia/Bangkok','YYMM'),'JOB'),inv.customer_id,inv.id,inv.quotation_id,
    (select string_agg(value->>'desc',', ') from jsonb_array_elements(inv.items)),p_due_date,inv.notes,'Active','Not Started','Waiting',
    inv.subtotal,coalesce(inv.discount,0),coalesce(inv.subtotal,0)-coalesce(inv.discount,0),coalesce(inv.vat_amount,0),inv.total,inv.total) returning id into jid;
  for it in select value from jsonb_array_elements(inv.items) loop
    q:=coalesce(nullif(it->>'qty','')::numeric,0);
    insert into job_order_items(job_order_id,seq,style_name,quantity,unit,unit_price,fabric_type,shirt_color,screen_color,technique,print_position,note,source_data,production_details)
    values(jid,n,it->>'desc',q,coalesce(nullif(it->>'unit',''),'ชิ้น'),nullif(it->>'price','')::numeric,coalesce(it->>'fabric_type',it->'production'->>'fabric_type'),coalesce(it->>'shirt_color',it->'production'->>'shirt_color'),coalesce(it->>'screen_color',it->'production'->>'screen_color'),coalesce(it->>'technique',it->'production'->>'technique'),coalesce(it->>'print_position',it->'production'->>'print_position'),it->>'note',it,it->'production') returning id into iid;
    if jsonb_typeof(it->'sizes')='object' then
      for sz in select key,value from jsonb_each_text(it->'sizes') loop
        if nullif(sz.value,'') is not null then
          if sz.value::numeric < 0 or sz.value::numeric <> trunc(sz.value::numeric) then raise exception 'จำนวนไซส์ไม่ถูกต้อง'; end if;
          if sz.value::numeric > 0 then insert into job_order_variants(job_order_item_id,size_label,qty) values(iid,sz.key,sz.value::integer); end if;
        end if;
      end loop;
    end if;
    n:=n+1;
  end loop;
  return jid;
end $$;
revoke all on function create_job_from_invoice(uuid,date) from public;
grant execute on function create_job_from_invoice(uuid,date) to authenticated;

-- Return only display names and ids, not account management data.
create or replace function list_job_assignees()
returns table(id uuid,full_name text) language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform workflow_role(array['owner','admin','sales','designer','production','accounting']);
  return query select p.id,p.full_name from profiles p where p.is_active and p.role <> 'accounting' order by p.full_name;
end $$;
revoke all on function list_job_assignees() from public;
grant execute on function list_job_assignees() to authenticated;

commit;
