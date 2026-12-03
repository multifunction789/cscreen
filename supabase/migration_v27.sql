-- Stock movement ledger. Existing quantities become explicit opening balances;
-- historical stock_in rows are NOT replayed (that would double-count stock).
begin;
create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  material_id uuid not null references materials(id),
  job_order_id uuid references job_orders(id),
  stock_in_id uuid references stock_in(id),
  kind text not null check(kind in ('opening','receive','issue','return')),
  qty_change numeric not null,
  balance_after numeric not null,
  note text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
alter table stock_movements enable row level security;
create policy stock_movements_read on stock_movements for select to authenticated
using(exists(select 1 from profiles where id=auth.uid() and is_active));
insert into stock_movements(request_id,material_id,kind,qty_change,balance_after,note)
select gen_random_uuid(),id,'opening',coalesce(qty,0),coalesce(qty,0),'ยอดยกมาตอนเริ่มระบบเคลื่อนไหวสต๊อก — ยังต้องตรวจนับยืนยัน' from materials;

create or replace function create_material(p_name text,p_unit text,p_category text,p_min numeric)
returns materials language plpgsql security definer set search_path=public,pg_temp as $$
declare m materials;
begin
  perform workflow_role(array['owner','admin','production']);
  if nullif(trim(p_name),'') is null or nullif(trim(p_unit),'') is null or p_min < 0 or p_min::text in ('NaN','Infinity','-Infinity') then raise exception 'ชื่อ หน่วย หรือขั้นต่ำไม่ถูกต้อง'; end if;
  insert into materials(code,name,unit,category,min_qty,qty,cost_per_unit)
  values('M-'||gen_random_uuid()::text,trim(p_name),trim(p_unit),p_category,coalesce(p_min,0),0,0) returning * into m;
  return m;
end $$;

create or replace function receive_material(p_request_id uuid,p_material_id uuid,p_qty numeric,p_cost numeric,p_supplier_id uuid,p_received_at date,p_note text,p_image_url text,p_vat numeric)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare m materials; movement stock_movements; sid uuid; balance numeric;
begin
  perform workflow_role(array['owner','admin','production']);
  if p_request_id is null or p_qty is null or p_qty<=0 or p_cost is null or p_cost<0 or p_vat is null or p_vat<0 or p_vat>100 or p_qty::text in ('NaN','Infinity','-Infinity') or p_cost::text in ('NaN','Infinity','-Infinity') then raise exception 'จำนวนหรือราคาไม่ถูกต้อง'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
  select * into movement from stock_movements where request_id=p_request_id;
  if found then
    if movement.kind <> 'receive' or movement.material_id <> p_material_id or movement.qty_change <> p_qty then raise exception 'รหัสคำขอถูกใช้กับรายการอื่นแล้ว'; end if;
    return movement.stock_in_id;
  end if;
  select * into m from materials where id=p_material_id for update;
  if not found then raise exception 'ไม่พบวัตถุดิบ'; end if;
  balance:=coalesce(m.qty,0)+p_qty;
  insert into stock_in(code,material_id,supplier_id,item_name,qty,cost_per_unit,total,vat_pct,received_at,note,image_url,lot_number,received_by)
  values('SI-'||p_request_id::text,m.id,p_supplier_id,m.name,p_qty,p_cost,round(p_qty*p_cost*(1+p_vat/100),2),p_vat,coalesce(p_received_at,(now() at time zone 'Asia/Bangkok')::date),p_note,p_image_url,'LOT-'||p_request_id::text,auth.uid()::text) returning id into sid;
  update materials set qty=balance,cost_per_unit=case when balance>0 then round((coalesce(m.qty,0)*coalesce(m.cost_per_unit,0)+p_qty*p_cost)/balance,4) else p_cost end where id=m.id;
  insert into stock_movements(request_id,material_id,stock_in_id,kind,qty_change,balance_after,note,created_by)
  values(p_request_id,m.id,sid,'receive',p_qty,balance,p_note,auth.uid());
  return sid;
end $$;

create or replace function move_job_material(p_request_id uuid,p_material_id uuid,p_job_id uuid,p_kind text,p_qty numeric,p_note text)
returns stock_movements language plpgsql security definer set search_path=public,pg_temp as $$
declare m materials; j job_orders; movement stock_movements; delta numeric; issued numeric;
begin
  perform workflow_role(array['owner','admin','production']);
  if p_request_id is null or p_kind not in ('issue','return') or p_qty is null or p_qty<=0 or p_qty::text in ('NaN','Infinity','-Infinity') then raise exception 'รายการเคลื่อนไหวไม่ถูกต้อง'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
  select * into movement from stock_movements where request_id=p_request_id;
  if found then
    if movement.kind<>p_kind or movement.material_id<>p_material_id or movement.job_order_id is distinct from p_job_id or abs(movement.qty_change)<>p_qty then raise exception 'รหัสคำขอถูกใช้กับรายการอื่นแล้ว'; end if;
    return movement;
  end if;
  select * into j from job_orders where id=p_job_id for update;
  if not found then raise exception 'กรุณาเลือกใบงาน'; end if;
  if p_kind='issue' and j.job_status in ('Completed','Cancelled') then raise exception 'ไม่สามารถเบิกให้ใบงานที่ปิดแล้ว'; end if;
  select * into m from materials where id=p_material_id for update;
  if not found then raise exception 'ไม่พบวัตถุดิบ'; end if;
  delta:=case when p_kind='issue' then -p_qty else p_qty end;
  if coalesce(m.qty,0)+delta<0 then raise exception 'สต๊อกไม่พอ คงเหลือ % %',m.qty,m.unit; end if;
  if p_kind='return' then
    select -coalesce(sum(qty_change),0) into issued from stock_movements where material_id=m.id and job_order_id=j.id and kind in ('issue','return');
    if p_qty>issued then raise exception 'คืนเกินจำนวนที่เบิกให้งานนี้'; end if;
  end if;
  update materials set qty=coalesce(qty,0)+delta where id=m.id returning * into m;
  insert into stock_movements(request_id,material_id,job_order_id,kind,qty_change,balance_after,note,created_by)
  values(p_request_id,m.id,j.id,p_kind,delta,m.qty,p_note,auth.uid()) returning * into movement;
  return movement;
end $$;

-- Stop the old invoice-side read/modify/write deduction and direct edits.
drop policy if exists auth_all_materials on materials;
create policy materials_read on materials for select to authenticated using(exists(select 1 from profiles where id=auth.uid() and is_active));
drop policy if exists auth_all_stock_in on stock_in;
create policy stock_in_read on stock_in for select to authenticated using(exists(select 1 from profiles where id=auth.uid() and is_active));
revoke all on function create_material(text,text,text,numeric),receive_material(uuid,uuid,numeric,numeric,uuid,date,text,text,numeric),move_job_material(uuid,uuid,uuid,text,numeric,text) from public;
grant execute on function create_material(text,text,text,numeric),receive_material(uuid,uuid,numeric,numeric,uuid,date,text,text,numeric),move_job_material(uuid,uuid,uuid,text,numeric,text) to authenticated;
commit;
