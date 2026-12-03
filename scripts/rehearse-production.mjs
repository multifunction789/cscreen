import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'

const input = process.argv[2]
if (!input) throw new Error('Supply a local snapshot JSON path; never commit snapshots.')
const snapshot = JSON.parse((await fs.readFile(input, 'utf8')).replace(/^\uFEFF/, '')).rows[0].snapshot
const db = new PGlite()
const q = name => '"' + name.replaceAll('"', '""') + '"'
await db.exec(`set timezone='UTC'; create role authenticated; create role anon; create role service_role;
create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;`)
for (const u of snapshot.users) await db.query('insert into auth.users(id,email) values($1,$2)', [u.id,u.email])
for (const [table, rows] of Object.entries(snapshot.tables)) {
  const columns = snapshot.columns.filter(c=>c.table_name===table).sort((a,b)=>a.ordinal_position-b.ordinal_position)
  const defs = columns.map(c=> {
    let type=c.data_type
    if(type==='character varying' && c.character_maximum_length) type+=`(${c.character_maximum_length})`
    if(type==='numeric' && c.numeric_precision) type+=`(${c.numeric_precision},${c.numeric_scale})`
    return `${q(c.column_name)} ${type}${c.column_default ? ' default '+c.column_default : ''}${c.is_nullable==='NO'?' not null':''}`
  })
  await db.exec(`create table ${q(table)} (${defs.join(',')})`)
  await db.query(`insert into ${q(table)} select * from jsonb_populate_recordset(null::${q(table)},$1)`,[JSON.stringify(rows)])
}
for (const foreign of [false,true]) for(const c of snapshot.constraints||[]) {
  if(c.definition.startsWith('FOREIGN KEY')!==foreign)continue
  await db.exec(`alter table ${c.table} add constraint ${q(c.name)} ${c.definition}`)
}
for(const f of snapshot.functions||[]) await db.exec(f.definition)
for(const t of snapshot.triggers||[]) await db.exec(t.definition)
for(const p of snapshot.policies||[]) {
  await db.exec(`create policy ${q(p.policyname)} on ${q(p.tablename)} as ${p.permissive} for ${p.cmd} to ${p.roles.map(q).join(',')}${p.qual?' using ('+p.qual+')':''}${p.with_check?' with check ('+p.with_check+')':''}`)
}
if(process.argv[3]) {
 try { await db.exec(await fs.readFile(process.argv[3],'utf8')); console.log('PASS exact cutover transaction') }
 catch(error){console.error('FAIL cutover',error.message,error.detail||'');process.exit(1)}
} else for(let v=10;v<=31;v++) {
  if(v===11)continue // Production activation is separately approved; never infer it from historical seed files.
  try { await db.exec(await fs.readFile(`supabase/migration_v${v}.sql`,'utf8')) }
  catch (error) { console.error('FAIL migration',v,error.message,error.detail||''); process.exit(1) }
  console.log('PASS migration',v)
}
for(const [table,rows] of Object.entries(snapshot.tables)) {
  const result=(await db.query(`select to_jsonb(t) as data from ${q(table)} t`)).rows.map(r=>r.data)
  assert.equal(result.length,rows.length,table+' row count')
  const key=rows[0]?.id!==undefined?'id':'key'
  const actual=new Map(result.map(r=>[r[key],r]))
  for(const original of rows) for(const [col,value] of Object.entries(original)) {
    assert.deepEqual(actual.get(original[key])?.[col],value,`${table}.${col} preserved`)
  }
  console.log('PASS original values preserved:',table,rows.length)
}
const policies=(await db.query("select * from pg_policies where tablename in ('job_orders','materials','stock_in') and policyname='allow_authenticated'")).rows
assert.equal(policies.length,0)
console.log('PASS generic production write-policy bypass removed')
if(process.argv[3]) {
 await db.exec('grant usage on schema public,auth to authenticated; grant select,insert,update,delete on all tables in schema public to authenticated; set role authenticated;')
 const owner=snapshot.users.find(u=>u.email==='multifunction789@gmail.com')
 const removed=snapshot.users.find(u=>u.email==='naeseek16@gmail.com')
 await db.query("select set_config('test.uid',$1,false)",[owner.id])
 assert.equal((await db.query('select count(*)::int as n from job_orders')).rows[0].n,80)
 const dup=snapshot.tables.job_orders.find(j=>j.invoice_id && snapshot.tables.job_orders.filter(k=>k.invoice_id===j.invoice_id).length>1)
 await assert.rejects(db.query('select create_job_from_invoice($1,null)',[dup.invoice_id]),/หลายใบ/)
 await assert.rejects(db.query("insert into job_orders(code,customer_id,invoice_id) values('DUP-TEST',$1,$2)",[dup.customer_id,dup.invoice_id]),/มีใบงานแล้ว/)
 const changed=await db.query("update job_orders set next_action='unauthorized direct write' returning id")
 assert.equal(changed.rows.length,0)
 await db.query("select set_config('test.uid',$1,false)",[removed.id])
 for(const table of Object.keys(snapshot.tables))assert.equal((await db.query(`select count(*)::int as n from ${q(table)}`)).rows[0].n,0,table+' inaccessible to disabled account')
 console.log('PASS owner access, disabled account denied, legacy duplicate protection, direct-write denial')
}
await db.close()
