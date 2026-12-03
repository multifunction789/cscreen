import fs from 'node:fs/promises'
const out=process.argv[2]
if(!out)throw Error('Supply output SQL path outside release upload')
let sql=`begin;
set local lock_timeout='10s';
set local statement_timeout='120s';
lock table customers,suppliers,invoices,quotations,job_orders,receipts,transactions,materials,stock_in,settings,cost_items in access exclusive mode;
do $$begin if to_regclass('public.profiles') is not null then raise exception 'Foundation already installed: inspect migration state before rerun'; end if; end $$;
`
for(let v=10;v<=31;v++) {
 if(v===11)continue
 sql+='\n-- MIGRATION '+v+'\n'+(await fs.readFile(`supabase/migration_v${v}.sql`,'utf8')).replace(/^begin;\s*$/gm,'').replace(/^commit;\s*$/gm,'')+'\n'
 if(v===10) sql+=`-- User approved account mapping in this task.
insert into profiles(id,full_name,role,is_active)
select id,case when email in ('multifunction789@gmail.com','csscreen6395@gmail.com') then 'เจ้าของ' else coalesce(raw_user_meta_data->>'full_name','') end,
case when email in ('multifunction789@gmail.com','csscreen6395@gmail.com') then 'owner' else 'sales' end,
email in ('multifunction789@gmail.com','csscreen6395@gmail.com') from auth.users;
do $$begin if (select count(*) from profiles where role='owner' and is_active)<>2 then raise exception 'Expected two approved owners'; end if; end $$;
`
 if(v===24)sql+='\n'+await fs.readFile('supabase/cutover_backfill.sql','utf8')+'\n'
}
sql+=`\nnotify pgrst,'reload schema';
commit;
select 'workflow-v31' as installed, (select count(*) from profiles where role='owner' and is_active) as owners, (select count(*) from job_orders) as jobs;
`
await fs.writeFile(out,sql)
console.log('Bundled migrations 10,12–31 with approved account mapping and one transaction.')
