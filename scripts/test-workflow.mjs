import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import { businessDate, deadlineState, jobQuantity, validateJobItems, invoiceSourceChanged } from '../lib/workflow.mjs'
import { thaiAmountToWords } from '../lib/money.mjs'

const db = new PGlite()
let passed = 0
async function test(name, run) { await run(); passed++; console.log('PASS',name) }
const owner='00000000-0000-0000-0000-000000000001'
const worker='00000000-0000-0000-0000-000000000002'
const designer='00000000-0000-0000-0000-000000000003'
const scalar = async (sql,args=[]) => Object.values((await db.query(sql,args)).rows[0])[0]
const current = async id => (await db.query('select * from job_orders where id=$1',[id])).rows[0]
await db.exec(`create role authenticated; create role anon; create schema auth;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
grant usage on schema public,auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;`)
await db.exec(await fs.readFile('supabase/schema.sql','utf8'))
for (let v=2;v<=24;v++) {
  if(v===11) continue // Named production accounts are never seeded by tests.
  await db.exec(await fs.readFile(`supabase/migration_v${v}.sql`,'utf8'))
}
await db.exec(`insert into auth.users(id) values('${owner}'),('${worker}'),('${designer}');
update profiles set role='owner',is_active=true,full_name='Owner Test' where id='${owner}';
update profiles set role='production',is_active=true,full_name='Production Test' where id='${worker}';
update profiles set role='designer',is_active=true,full_name='Designer Test' where id='${designer}';
set test.uid='${owner}';`)
await db.exec(await fs.readFile('supabase/migration_v25.sql','utf8'))
await db.exec(await fs.readFile('supabase/migration_v26.sql','utf8'))
await db.exec(await fs.readFile('supabase/migration_v27.sql','utf8'))
await db.exec(await fs.readFile('supabase/migration_v28.sql','utf8'))
await db.exec(await fs.readFile('supabase/migration_v29.sql','utf8'))
await db.exec('grant select,insert,update,delete on all tables in schema public to authenticated; set role authenticated;')
const customer=await scalar("insert into customers(code,name) values('TEST-C','Test customer') returning id")
const invoice=await scalar(`insert into invoices(code,customer_id,items,total,due_date) values('INV-TEST',$1,$2,1000,'2026-12-31') returning id`,[customer,JSON.stringify([{desc:'Bag',qty:12,price:20,sizes:{},technique:'DTF'},{desc:'Shirt',qty:5,price:50,sizes:{S:2,'CUSTOM-8XL':3}}])])
let job
await test('invoice conversion preserves unsized quantity, custom size, source data and independent delivery date',async()=>{
  job=await scalar('select create_job_from_invoice($1,$2)',[invoice,'2026-10-12'])
  assert.equal(new Date((await current(job)).due_date).toISOString().slice(0,10),'2026-10-12')
  const items=(await db.query('select * from job_order_items where job_order_id=$1 order by seq',[job])).rows
  assert.equal(Number(items[0].quantity),12); assert.equal(items[0].source_data.technique,'DTF')
  assert.equal(await scalar("select qty from job_order_variants where size_label='CUSTOM-8XL'"),3)
})
await test('repeat invoice conversion returns the same job',async()=>{
  assert.equal(await scalar('select create_job_from_invoice($1,null)',[invoice]),job)
  assert.equal(await scalar('select count(*)::int from job_orders where invoice_id=$1',[invoice]),1)
})
await test('production cannot start without approved artwork and an assignee',async()=>{
  await assert.rejects(db.query("select update_job_workflow($1,'{\"production_status\":\"In Production\"}',0)",[job]),/ผู้รับผิดชอบ|อนุมัติ/)
  assert.equal((await current(job)).production_status,'Waiting')
})
async function patch(id, data, revision) { return scalar('select update_job_workflow($1,$2,$3)',[id,JSON.stringify(data),revision ?? (await current(id)).revision]) }
await test('plan and status record history atomically; stale revision fails',async()=>{
  await patch(job,{assigned_to:worker,next_action:'Print tomorrow',artwork_status:'Approved'})
  assert.equal((await current(job)).revision,1)
  assert.ok(await scalar('select count(*)::int from job_status_history where job_order_id=$1',[job])>=4)
  await assert.rejects(patch(job,{next_action:'stale'},0),/โหลดใหม่/)
})
await test('production role cannot approve artwork',async()=>{
  await db.exec(`set test.uid='${worker}'`)
  await assert.rejects(patch(job,{artwork_status:'Revision'}),/ไม่มีสิทธิ์/)
  await patch(job,{production_status:'In Production'})
  await db.exec(`set test.uid='${owner}'`)
})
await test('item failure rolls back deletion and partial insertion',async()=>{
  const before=await scalar('select count(*)::int from job_order_items where job_order_id=$1',[job])
  const items=[{style_name:'valid',quantity:2,variants:[]},{style_name:'invalid',quantity:-1,variants:[]}]
  await assert.rejects(db.query('select replace_job_items($1,$2,$3)',[job,JSON.stringify(items),(await current(job)).revision]))
  assert.equal(await scalar('select count(*)::int from job_order_items where job_order_id=$1',[job]),before)
})
await test('item editor preserves generic and nonstandard sizes and returns revision',async()=>{
  const items=[{style_name:'Bag',quantity:12,unit:'ใบ',variants:[]},{style_name:'Custom shirt',quantity:0,variants:[{size_label:'CUSTOM-8XL',qty:3}]}]
  const rev=(await current(job)).revision
  assert.equal(await scalar('select replace_job_items($1,$2,$3)',[job,JSON.stringify(items),rev]),rev+1)
  assert.equal(await scalar("select qty from job_order_variants where size_label='CUSTOM-8XL'"),3)
  await assert.rejects(db.query('select replace_job_items($1,$2,$3)',[job,JSON.stringify(items),rev]),/โหลดใหม่/)
})
await test('direct item writes are denied by RLS',async()=>{
  await assert.rejects(db.query("insert into job_order_items(job_order_id,style_name) values($1,'bypass')",[job]),/row-level security/)
})
await test('delivery requires ready-to-deliver; completion locks item editing',async()=>{
  await assert.rejects(patch(job,{production_status:'Delivered'}),/พร้อมส่ง/)
  await patch(job,{production_status:'QC'})
  await patch(job,{production_status:'Ready to Deliver'})
  await patch(job,{production_status:'Delivered'})
  assert.equal((await current(job)).job_status,'Completed')
  assert.equal((await current(job)).status,'ส่งงานแล้ว')
  await assert.rejects(db.query('select replace_job_items($1,$2,$3)',[job,'[]',(await current(job)).revision]),/ปิดแล้ว/)
})
let receipt
await test('installment receipt and settlement work after delivery',async()=>{
  receipt=await scalar('select (create_invoice_receipt($1,300)).id',[invoice])
  await scalar("select settle_receipt($1,'โอน')",[receipt])
  assert.equal((await current(job)).payment_status,'Partially Paid')
  assert.equal(await scalar('select count(*)::int from transactions where receipt_id=$1',[receipt]),1)
})
await test('double settlement does not duplicate income',async()=>{
  await scalar("select settle_receipt($1,'โอน')",[receipt])
  assert.equal(await scalar('select count(*)::int from transactions where receipt_id=$1',[receipt]),1)
})
await test('remaining installment settles the full invoice and prevents over-collection',async()=>{
  await assert.rejects(db.query('select create_invoice_receipt($1,701)',[invoice]),/ยอดรับเงิน/)
  const second=await scalar('select (create_invoice_receipt($1,700)).id',[invoice])
  await scalar("select settle_receipt($1,'เงินสด')",[second])
  assert.equal((await current(job)).payment_status,'Paid')
  await assert.rejects(db.query('delete from receipts where id=$1',[receipt]),/ห้ามลบ/)
})
await test('unauthenticated and inactive requests cannot convert invoices',async()=>{
  await db.exec("set test.uid=''")
  await assert.rejects(db.query('select create_job_from_invoice($1,null)',[invoice]),/ไม่มีสิทธิ์/)
  await db.exec(`set test.uid='${owner}'`)
})
await test('Bangkok dates, overdue state and legacy quantities',()=>{
  assert.equal(businessDate(new Date('2026-09-22T18:00:00Z')),'2026-09-23')
  assert.equal(deadlineState({job_status:'Active',due_date:null},'2026-09-23'),'missing')
  assert.equal(deadlineState({job_status:'Active',due_date:'2026-09-22'},'2026-09-23'),'overdue')
  assert.equal(deadlineState({job_status:'Completed',due_date:'2026-09-22'},'2026-09-23'),'closed')
  assert.equal(jobQuantity({items:{rows:[{qtys:{S:2,M:3}},{qty:7}]}}),12)
  assert.ok(validateJobItems([{style_name:'Bad',quantity:2,variants:[{size_label:'L',qty:-1}]}]))
})
await test('quote and invoice entry points reuse one job and preserve unsized quantities',async()=>{
  const q=await scalar("insert into quotations(code,customer_id,items,total) values('QT-TEST',$1,$2,500) returning id",[customer,JSON.stringify([{desc:'Design service',qty:1,price:500,sizes:{}}])])
  const qj=await scalar('select confirm_quotation_to_job($1)',[q])
  assert.equal(Number(await scalar('select quantity from job_order_items where job_order_id=$1',[qj])),1)
  assert.equal(await scalar('select count(*)::int from job_status_history where job_order_id=$1',[qj]),1)
  const inv=await scalar("insert into invoices(code,customer_id,quotation_id,items,total) values('INV-Q',$1,$2,$3,500) returning id",[customer,q,JSON.stringify([{desc:'Design service',qty:1,price:500}])])
  assert.equal(await scalar('select create_job_from_invoice($1,null)',[inv]),qj)
  assert.equal(await scalar('select confirm_quotation_to_job($1)',[q]),qj)
})
let material, stockJob
await test('receiving stock increases balance once on retries',async()=>{
  material=await scalar("select (create_material('Test fabric','เมตร','ผ้า',5)).id")
  const token='00000000-0000-0000-0000-000000000101'
  const receive=()=>scalar('select receive_material($1,$2,100,20,null,null,null,null,0)',[token,material])
  const sid=await receive(); assert.equal(await receive(),sid)
  assert.equal(Number(await scalar('select qty from materials where id=$1',[material])),100)
  assert.equal(await scalar('select count(*)::int from stock_movements where material_id=$1',[material]),1)
})
await test('issuing 30 and returning 5 leaves 75 with job-linked history',async()=>{
  stockJob=await scalar("insert into job_orders(code,customer_id,item_desc) values('JOB-STOCK',$1,'Stock test') returning id",[customer])
  const args=['00000000-0000-0000-0000-000000000102',material,stockJob]
  const issue=()=>scalar("select move_job_material($1,$2,$3,'issue',30,'test')",args)
  await issue(); await issue()
  await scalar("select move_job_material($1,$2,$3,'return',5,'test')",['00000000-0000-0000-0000-000000000103',material,stockJob])
  assert.equal(Number(await scalar('select qty from materials where id=$1',[material])),75)
})
await test('insufficient stock and excess returns roll back without hiding deficits',async()=>{
  await assert.rejects(db.query("select move_job_material($1,$2,$3,'issue',76,'test')",['00000000-0000-0000-0000-000000000104',material,stockJob]),/สต๊อกไม่พอ/)
  await assert.rejects(db.query("select move_job_material($1,$2,$3,'return',26,'test')",['00000000-0000-0000-0000-000000000105',material,stockJob]),/คืนเกิน/)
  assert.equal(Number(await scalar('select qty from materials where id=$1',[material])),75)
})
await test('old direct stock deduction is blocked',async()=>{
  const result=await db.query('update materials set qty=0 where id=$1 returning id',[material])
  assert.equal(result.rows.length,0)
  assert.equal(Number(await scalar('select qty from materials where id=$1',[material])),75)
})
await test('transaction failure rolls back receipt paid flag and job payment status',async()=>{
  const r=await scalar("select (create_invoice_receipt($1,10)).id",[await scalar("insert into invoices(code,customer_id,total) values('INV-FAIL',$1,10) returning id",[customer])])
  await db.exec("reset role; create function test_fail_income() returns trigger language plpgsql as $$ begin raise exception 'SIMULATED_FAILURE'; end $$; create trigger test_fail before insert on transactions for each row execute function test_fail_income(); set role authenticated;")
  await assert.rejects(db.query("select settle_receipt($1,'โอน')",[r]),/SIMULATED_FAILURE/)
  assert.equal(await scalar('select paid from receipts where id=$1',[r]),false)
  await db.exec('reset role; drop trigger test_fail on transactions; drop function test_fail_income(); set role authenticated;')
})
await test('legacy promotion retains complete original files and quantities',async()=>{
  const snapshot={type:'size_matrix',rows:[{style:'Legacy shirt',qtys:{L:'4','8XL':'2'}}],reference_images:['https://example.invalid/reference.png'],custom_production_note:'keep me'}
  const legacy=await scalar("insert into job_orders(code,customer_id,items) values('LEGACY-TEST',$1,$2) returning id",[customer,JSON.stringify(snapshot)])
  await scalar('select promote_legacy_job($1,0)',[legacy])
  const promoted=await current(legacy)
  assert.deepEqual(promoted.legacy_snapshot,snapshot)
  assert.equal(promoted.items.type,'migrated_legacy')
  assert.equal(await scalar('select sum(qty)::int from job_order_variants v join job_order_items i on i.id=v.job_order_item_id where i.job_order_id=$1',[legacy]),6)
  await scalar('select promote_legacy_job($1,0)',[legacy])
  assert.equal(await scalar('select count(*)::int from job_order_items where job_order_id=$1',[legacy]),1)
})
await test('source change warning compares content not JSON key order',()=>{
  const j={invoices:{items:[{qty:2,desc:'Bag'}]},job_order_items:[{seq:0,source_data:{desc:'Bag',qty:2}}]}
  assert.equal(invoiceSourceChanged(j),false)
  j.invoices.items[0].qty=3;assert.equal(invoiceSourceChanged(j),true)
})
await test('Thai amounts handle ending-one and satang without incorrect suffix',()=>{
  assert.equal(thaiAmountToWords(21),'ยี่สิบเอ็ดบาทถ้วน')
  assert.equal(thaiAmountToWords(100.5),'หนึ่งร้อยบาทห้าสิบสตางค์')
  assert.equal(thaiAmountToWords(0),'ศูนย์บาทถ้วน')
})
console.log(`${passed} tests passed. In-memory PostgreSQL only; no production connection.`)
await db.close()
