-- Repair the second entry point as well: quotes retain generic quantities and
-- custom sizes, and use the same history trigger as invoice-created jobs.
begin;
create or replace function confirm_quotation_to_job(p_quotation_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare q quotations; jid uuid; iid uuid; it jsonb; sz record; n integer:=0;
begin
  perform workflow_role(array['owner','admin','sales']);
  select * into q from quotations where id=p_quotation_id for update;
  if not found then raise exception 'ไม่พบใบเสนอราคา'; end if;
  select id into jid from job_orders where quotation_id=q.id;
  if jid is not null then return jid; end if;
  if jsonb_typeof(q.items) is distinct from 'array' or jsonb_array_length(q.items)=0 then raise exception 'ใบเสนอราคาไม่มีรายการ'; end if;
  insert into job_orders(code,customer_id,quotation_id,brand_id,item_desc,due_date,note,sales_subtotal,discount,sales_amount,vat_amount,sales_total,total)
  values(next_number('JOB',to_char(now() at time zone 'Asia/Bangkok','YYMM'),'JOB'),q.customer_id,q.id,q.brand_id,
    coalesce(q.item_desc,(select string_agg(value->>'desc',', ') from jsonb_array_elements(q.items))),q.due_date,q.notes,
    q.subtotal,coalesce(q.discount,0),coalesce(q.subtotal,0)-coalesce(q.discount,0),coalesce(q.vat_amount,0),q.total,q.total) returning id into jid;
  for it in select value from jsonb_array_elements(q.items) loop
    insert into job_order_items(job_order_id,seq,style_name,quantity,unit,unit_price,fabric_type,shirt_color,screen_color,technique,print_position,note,source_data,production_details)
    values(jid,n,it->>'desc',coalesce(nullif(it->>'qty','')::numeric,0),coalesce(nullif(it->>'unit',''),'ชิ้น'),nullif(it->>'price','')::numeric,coalesce(it->>'fabric_type',it->'production'->>'fabric_type'),coalesce(it->>'shirt_color',it->'production'->>'shirt_color'),coalesce(it->>'screen_color',it->'production'->>'screen_color'),coalesce(it->>'technique',it->'production'->>'technique'),coalesce(it->>'print_position',it->'production'->>'print_position'),it->>'note',it,it->'production') returning id into iid;
    if jsonb_typeof(it->'sizes')='object' then
      for sz in select key,value from jsonb_each_text(it->'sizes') loop
        if nullif(sz.value,'') is not null then
          if sz.value::numeric<0 or sz.value::numeric<>trunc(sz.value::numeric) then raise exception 'จำนวนไซส์ไม่ถูกต้อง'; end if;
          if sz.value::numeric>0 then insert into job_order_variants(job_order_item_id,size_label,qty) values(iid,sz.key,sz.value::integer); end if;
        end if;
      end loop;
    end if;
    n:=n+1;
  end loop;
  update quotations set status='Confirmed' where id=q.id;
  return jid;
end $$;
revoke all on function confirm_quotation_to_job(uuid) from public;
grant execute on function confirm_quotation_to_job(uuid) to authenticated;

create or replace function link_job_invoice(p_job_id uuid,p_invoice_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare inv invoices; j job_orders;
begin
  perform workflow_role(array['owner','admin','sales']);
  select * into inv from invoices where id=p_invoice_id for update;
  if not found then raise exception 'ไม่พบใบแจ้งหนี้'; end if;
  select * into j from job_orders where id=p_job_id for update;
  if not found then raise exception 'ไม่พบใบงาน'; end if;
  if j.customer_id is distinct from inv.customer_id then raise exception 'ลูกค้าในใบงานและใบแจ้งหนี้ไม่ตรงกัน'; end if;
  if j.invoice_id=inv.id then return j.id; end if;
  if j.invoice_id is not null or exists(select 1 from job_orders where invoice_id=inv.id) then raise exception 'มีการเชื่อมใบงานกับใบแจ้งหนี้แล้ว'; end if;
  if j.quotation_id is distinct from inv.quotation_id and j.quotation_id is not null then raise exception 'ใบเสนอราคาอ้างอิงไม่ตรงกัน'; end if;
  update job_orders set invoice_id=inv.id where id=j.id;
  insert into job_status_history(job_order_id,field_changed,new_value,changed_by) values(j.id,'invoice_id',inv.code,auth.uid());
  return j.id;
end $$;
revoke all on function link_job_invoice(uuid,uuid) from public;
grant execute on function link_job_invoice(uuid,uuid) to authenticated;
commit;
