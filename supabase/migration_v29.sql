-- Explicit, reversible-in-data promotion of an active legacy size matrix.
-- Keep the complete original JSON (including images and vendor-specific keys).
begin;
alter table job_orders add column if not exists legacy_snapshot jsonb;
create or replace function promote_legacy_job(p_job_id uuid,p_revision integer)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare j job_orders; inv invoices; row_data jsonb; sz record; iid uuid; n integer:=0; q numeric; label text;
begin
  perform workflow_role(array['owner','admin','sales','designer']);
  select * into j from job_orders where id=p_job_id for update;
  if not found then raise exception 'ไม่พบใบงาน'; end if;
  if j.items->>'type' is distinct from 'size_matrix' then return j.id; end if;
  if p_revision is null or p_revision<>j.revision then raise exception 'ข้อมูลถูกแก้ไขแล้ว กรุณาโหลดใหม่'; end if;
  if j.job_status in ('Completed','Cancelled') then raise exception 'งานปิดแล้ว'; end if;
  if exists(select 1 from job_order_items where job_order_id=j.id) then raise exception 'พบรายการใหม่อยู่แล้ว กรุณาตรวจข้อมูลก่อนย้าย'; end if;
  if jsonb_typeof(j.items->'rows') is distinct from 'array' then raise exception 'รูปแบบรายการเดิมไม่ถูกต้อง'; end if;
  select * into inv from invoices where id=j.invoice_id;
  for row_data in select value from jsonb_array_elements(j.items->'rows') loop
    label:=coalesce(row_data->>'style',row_data->>'desc','รายการเดิม');
    q:=coalesce(nullif(row_data->>'ordered_qty','')::numeric,nullif(row_data->>'quantity','')::numeric,nullif(row_data->>'qty','')::numeric,0);
    -- Only restore a missing generic quantity when both index and label match;
    -- otherwise leave it unknown for the operator to verify.
    if q=0 and inv.items->n->>'desc'=label then q:=coalesce(nullif(inv.items->n->>'qty','')::numeric,0); end if;
    insert into job_order_items(job_order_id,seq,style_name,quantity,unit,fabric_type,shirt_color,screen_color,technique,print_position,note,production_details)
    values(j.id,n,label,q,coalesce(row_data->>'unit','ชิ้น'),coalesce(row_data->'production'->>'fabric_type',row_data->>'fabric_type',j.items->>'fabric_type'),coalesce(row_data->'production'->>'shirt_color',row_data->>'shirt_color',j.items->>'shirt_color'),coalesce(row_data->'production'->>'screen_color',row_data->>'screen_color',j.items->>'screen_color'),coalesce(row_data->'production'->>'technique',row_data->>'technique',j.items->'design_detail'->>'technique'),coalesce(row_data->'production'->>'print_position',row_data->>'print_position',j.items->'design_detail'->>'position'),row_data->>'note',row_data->'production') returning id into iid;
    if jsonb_typeof(row_data->'qtys')='object' then
      for sz in select key,value from jsonb_each_text(row_data->'qtys') loop
        if nullif(sz.value,'') is not null then
          if sz.value::numeric<0 or sz.value::numeric<>trunc(sz.value::numeric) then raise exception 'จำนวนเดิมไม่ถูกต้อง กรุณาตรวจข้อมูล'; end if;
          if sz.value::numeric>0 then insert into job_order_variants(job_order_item_id,size_label,qty) values(iid,sz.key,sz.value::integer); end if;
        end if;
      end loop;
    end if;
    n:=n+1;
  end loop;
  update job_orders set legacy_snapshot=items,items=jsonb_build_object('type','migrated_legacy') where id=j.id;
  insert into job_status_history(job_order_id,field_changed,new_value,changed_by,note)
    values(j.id,'items','เปิดแก้ไขรายการเดิม',auth.uid(),'เก็บรายการและไฟล์เดิมครบใน legacy_snapshot');
  return j.id;
end $$;
revoke all on function promote_legacy_job(uuid,integer) from public;
grant execute on function promote_legacy_job(uuid,integer) to authenticated;
commit;
