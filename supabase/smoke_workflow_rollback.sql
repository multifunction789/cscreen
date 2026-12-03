-- Run only as an authorized owner, inside a transaction that always rolls back.
-- Caller prepends BEGIN, SET LOCAL ROLE authenticated and the owner JWT subject.
do $$
declare c uuid; inv uuid; j uuid; rec receipts; mat materials; rev integer; code_suffix text:=gen_random_uuid()::text;
begin
  insert into customers(code,name) values('SMOKE-'||code_suffix,'Deployment smoke test (rolled back)') returning id into c;
  insert into invoices(code,customer_id,items,subtotal,total)
    values('SMOKE-'||code_suffix,c,'[{"desc":"test","qty":2,"price":50,"production":{"fabric_type":"Cotton","neck_type":"คอกลม"}}]',100,100) returning id into inv;
  j:=create_job_from_invoice(inv,current_date+7);
  if create_job_from_invoice(inv,current_date+7)<>j then raise exception 'Duplicate job conversion'; end if;
  if not exists(select 1 from job_order_items where job_order_id=j and quantity=2 and fabric_type='Cotton' and production_details->>'neck_type'='คอกลม') then raise exception 'Source specs lost'; end if;
  select revision into rev from job_orders where id=j;
  perform update_job_workflow(j,jsonb_build_object('assigned_to',auth.uid(),'next_action','test'),rev);
  select revision into rev from job_orders where id=j;
  perform replace_job_items(j,'[{"style_name":"test","quantity":2,"unit":"ชิ้น","variants":[]}]',rev);
  select * into rec from create_invoice_receipt(inv,50,gen_random_uuid());
  perform settle_receipt(rec.id,'โอน');
  perform settle_receipt(rec.id,'โอน');
  if (select count(*) from transactions where receipt_id=rec.id)<>1 then raise exception 'Duplicate income'; end if;
  if (select payment_status from job_orders where id=j)<>'Partially Paid' then raise exception 'Wrong payment status'; end if;
  select * into mat from create_material('Deployment stock test','ชิ้น','test',0);
  perform receive_material(gen_random_uuid(),mat.id,10,5,null,current_date,null,null,0);
  perform move_job_material(gen_random_uuid(),mat.id,j,'issue',3,null);
  perform move_job_material(gen_random_uuid(),mat.id,j,'return',1,null);
  if (select qty from materials where id=mat.id)<>8 then raise exception 'Wrong stock balance'; end if;
end $$;
rollback;
select 'PASS: invoice, job, specs, plan, items, receipt, income, stock; all test writes rolled back' as result;
