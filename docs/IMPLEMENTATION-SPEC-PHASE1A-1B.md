# CSCREEN ERP V2 — Implementation Specification: Phase 1A + Phase 1B (Rev.2 / FROZEN)

> 🔒 **สถานะ: FROZEN** — ผ่านการตรวจรอบสุดท้ายแล้ว ไม่เพิ่ม Feature ใหม่อีก ขั้นถัดไปคือเริ่ม Coding ตามลำดับใน section 8
> อ้างอิง `CSCREEN-AS-IS-Architecture.md` (สภาพจริงของระบบปัจจุบัน) และ `CSCREEN-TOBE-V2-Architecture.md` **Rev.4 (FROZEN)** — เอกสารนี้ไม่ออกแบบใหม่ ใช้สิ่งที่ Freeze ไว้แล้วมาแตกเป็นแผนลงมือทำจริงเฉพาะ **Phase 1A (Foundation)** และ **Phase 1B (Job Order V2)** เท่านั้น

## สรุปการแก้ไขรอบสุดท้าย Rev.1 → Rev.2 (FROZEN)

| จุดที่แก้ | ปัญหาที่พบใน Rev.1 | แก้อย่างไรใน Rev.2 |
|---|---|---|
| **1. Legacy Status Sync** | ระหว่าง Parallel Run หน้า Job Order เดิมยังแก้ `job_orders.status` ได้ แต่ 4-status ใหม่ไม่ update ตาม → Data Drift | เพิ่ม **Temporary Compatibility Trigger** (`013_create_status_compat_trigger.sql`) map `status` เดิม → 4-status ใหม่ทุกครั้งที่เปลี่ยนจากหน้า Legacy, ใช้เฉพาะช่วง Parallel Run แล้ว DROP ทิ้งหลัง Cutover สมบูรณ์ (`015_drop_status_compat_trigger.sql`) |
| **2. RPC Security** | `confirm_quotation_to_job()` เป็น `SECURITY DEFINER` แต่พึ่ง Authorization ที่ Server Action อย่างเดียว — เรียก RPC ตรงข้าม Server Action ได้ | เพิ่ม Authorization **ภายใน RPC เอง** (เช็ก `auth.uid()`, `profiles.is_active`, `profiles.role`), `set search_path` แบบ explicit, `REVOKE ALL FROM PUBLIC` + `GRANT EXECUTE TO authenticated` เท่านั้น — เป็น defense-in-depth 4 ชั้น (UI + Server Action + RPC + RLS) |
| **3. Duplicate Job Prevention** | เช็กแค่ `quotations.status` ไม่พอกันสร้าง Job ซ้ำตอน concurrent request | เพิ่มป้องกัน 3 ชั้นใน RPC: (A) `SELECT ... FOR UPDATE` ล็อก quotation row, (B) เช็กว่ามี Job ของ quotation นี้แล้วหรือยัง (คืน id เดิมถ้ามี — idempotent), (C) **Partial Unique Index** `job_orders(quotation_id) WHERE quotation_id IS NOT NULL` เป็น safety net ระดับ DB |
| **4. User Provisioning** | Migration เดิมตั้ง existing user **ทุกคน** เป็น `owner` แบบกว้าง ๆ, user ใหม่ default `is_active` ไม่ชัดเจน | `profiles.is_active` default **`false`**, seed Owner ด้วย migration ที่ระบุ email ชัดเจนทีละคน (ไม่ auto-elevate ใครทั้งนั้น), user ใหม่ต้องรอ Owner/Admin กด Activate ก่อนถึงจะใช้ Business Data/Server Action/RPC ได้ — `requireSession`/`requireRole`/RLS/RPC ทุกจุดเช็ก `is_active` |

## ขอบเขตของเอกสารนี้ (Scope)

**อยู่ในขอบเขต (Phase 1A + 1B):**
Auth Guard จริง, `profiles`/Role พื้นฐาน, Server Action/Service layer เริ่มต้น, `document_sequences` + Atomic Running Number, `brands` (ตารางเท่านั้น — UI Template เต็มรูปแบบเป็น Phase 2), Job Order V2 ทั้งโครง (`job_orders` ปรับใหม่ทั้ง 4-status + Price Snapshot + `next_action`, `job_order_items`/`job_order_variants`, `job_status_history`, `job_files`), RPC `confirm_quotation_to_job()`, Quick Job, Quotation ปรับให้พอใช้กับ Confirm Job ได้ (brand_id, due_date)

**ไม่อยู่ในขอบเขตนี้ (Phase ถัดไป — จะมี Spec แยก):**
`payments`/`receipts`/Outstanding (Phase 1D), `job_costs`/Job Costing (Phase 1D), `stock_movements` (Phase 1D), Production Kanban/Artwork Approve Workflow เต็มรูปแบบ + Calendar (Phase 1C — คอลัมน์ status สร้างไว้แล้วใน 1B แต่ UI/Workflow เต็มไปทำ 1C), Marketing UI (Phase 2), Multi-brand Document Template เต็มรูปแบบ (Phase 2), Invoice/Receipt/Stock/Finance/Cost หน้าเดิม — **ไม่แตะ ใช้ `lib/db.js` เดิมต่อไปจนถึง Phase ของมัน**

**การตัดสินใจสำคัญ 1 จุด**: คอลัมน์ 4-status (`job_status`, `payment_status`, `artwork_status`, `production_status`) และ `next_action` ถูกสร้างพร้อมกันทั้งหมดใน Phase 1B ตอน ALTER `job_orders` (ไม่ใช่ทยอยเพิ่มทีละ Phase) เพื่อไม่ต้อง ALTER ตารางเดียวกันซ้ำหลายรอบ — แต่ **UI ที่ใช้ปุ่ม/Kanban เปลี่ยน Production Status, ปุ่มอนุมัติ Artwork, และ Calendar ยังไม่ทำใน 1B** ส่วนนั้นเป็นของ Phase 1C ตามเดิม

---

## 1. Database Migration Order

หลักการ: **Additive เท่านั้น** (ไม่ DROP/RENAME คอลัมน์เดิมใน Phase นี้), แต่ละไฟล์รันแยกได้ atomic, เรียงตาม dependency

| # | ไฟล์ | ทำอะไร | ขึ้นกับ |
|---|---|---|---|
| 1A-1 | `001_create_profiles.sql` | สร้าง `profiles` + `role` check constraint + trigger auto-insert เมื่อมี `auth.users` ใหม่ (default role = `sales`, **`is_active` default `false`** — Rev.2) | `auth.users` (มีอยู่แล้ว) |
| 1A-2 | `002_seed_named_owner.sql` | **(Rev.2 เปลี่ยนจากเดิม)** Seed Owner โดยระบุ **email ที่กำหนดเองชัดเจน** (parameter ในไฟล์ migration) ตั้ง `role='owner', is_active=true` **เฉพาะบัญชีนั้น** — user เดิม/ใหม่คนอื่นที่มีอยู่ **ไม่ถูก auto-elevate** ทั้งหมด | 001 |
| 1A-3 | `003_create_document_sequences.sql` | สร้างตาราง `document_sequences` + RPC `next_number(doc_type, period, prefix)` (atomic, ใช้ `ON CONFLICT ... DO UPDATE` กันชนกัน) | — |
| 1A-4 | `004_create_brands.sql` | สร้างตาราง `brands` + seed 1 แถวจากค่าคงที่เดิมใน `lib/shop.js` (`is_default = true`) | — |
| 1B-1 | `005_alter_job_orders_phase1b.sql` | ALTER `job_orders`: เพิ่ม 4-status columns, `next_action`, `quotation_id` (FK ใหม่ → `quotations`), `assigned_to`, `is_urgent`, `artwork_due_date`, `problem_note`, `brand_id`, Price Snapshot 5 คอลัมน์, `created_by`; ผ่อน `invoice_id` ให้ nullable ที่ระดับ DB; **(Rev.2 เพิ่ม)** สร้าง **Partial Unique Index** `job_orders_quotation_id_unique ON job_orders(quotation_id) WHERE quotation_id IS NOT NULL` | 001, 003, 004 |
| 1B-2 | `006_create_job_order_items.sql` | สร้างตาราง `job_order_items` | 005 |
| 1B-3 | `007_create_job_order_variants.sql` | สร้างตาราง `job_order_variants` | 006 |
| 1B-4 | `008_create_job_status_history.sql` | สร้างตาราง `job_status_history` | 001, 005 |
| 1B-5 | `009_create_job_files.sql` | สร้างตาราง `job_files` | 001, 005 |
| 1B-6 | `010_alter_quotations_phase1b.sql` | ALTER `quotations`: เพิ่ม `brand_id`, `due_date`; **ไม่เปลี่ยนชื่อค่า `status` เดิม** (`รออนุมัติ/อนุมัติแล้ว/แปลงเป็น Invoice/ปฏิเสธ`) ในรอบนี้ — เพิ่มค่าใหม่ `'Confirmed'` เป็นอีกค่าที่ใช้ได้ควบคู่กัน เพื่อไม่กระทบ Quotation UI เดิมที่ยังไม่ได้แก้ (ดู Migration Plan section 6) | 004 |
| 1B-7 | `011_create_rpc_confirm_quotation_to_job.sql` | สร้าง RPC `confirm_quotation_to_job(p_quotation_id uuid)` แบบ atomic **(Rev.2: เขียนใหม่ทั้งฟังก์ชัน — มี Authorization ภายในตัวเอง + Duplicate Prevention 3 ชั้น + REVOKE/GRANT)** ดูรายละเอียดเต็มใน section 2 | 005 (unique index), 006, 007, 003, 008, 001 |
| 1B-8 | `012_backfill_job_orders_status.sql` | Backfill: map `job_orders.status` (7 ค่าเดิม) → `job_status/payment_status/artwork_status/production_status` ใหม่ตามตาราง Mapping ใน Architecture section 19 | 005 |
| 1B-9 *(Rev.2 เพิ่มใหม่)* | `013_create_status_compat_trigger.sql` | สร้าง **Temporary Compatibility Trigger** บน `job_orders` — เมื่อ `status` (คอลัมน์เดิม) ถูกแก้จากหน้า Legacy ระหว่าง Parallel Run ให้ auto-map ไปอัปเดต 4-status ใหม่ตาม Mapping เดียวกับ backfill (ดูรายละเอียดใน section 2 และ 6) | 005, 012 |
| 1B-10 | `014_enable_rls_role_based.sql` | เปลี่ยน RLS policy ของตารางที่แตะใน Phase นี้ (`job_orders`, `job_order_items`, `job_order_variants`, `job_status_history`, `job_files`, `brands`, `profiles`) จาก `using(true)` → policy อิง `profiles.role` **และ `is_active`** | 001 |
| 1A-5 (deploy พร้อม 1A-1..4) | `middleware.ts` (code, ไม่ใช่ SQL) | เปิด Auth Guard จริง (`matcher` ครอบ `(dashboard)/*`, เช็ก session **+ `profiles.is_active`**, redirect `/login`หรือหน้า "รอ Activate" ถ้าไม่ผ่าน) | 001 |
| Post-Cutover *(Rev.2 เพิ่มใหม่ — รันแยก ไม่อยู่ใน batch เดียวกับ 13 ไฟล์ข้างบน)* | `015_drop_status_compat_trigger.sql` | **DROP** Trigger จาก 1B-9 — รันเมื่อ Cutover สมบูรณ์และหน้า Legacy เลิกใช้งานแล้วเท่านั้น (ดู section 6 ขั้นที่ 9) | Cutover เสร็จสมบูรณ์ |

**ตารางที่ไม่แตะเลยใน Phase 1A/1B**: `customers`, `suppliers`, `materials`, `stock_in`, `invoices`, `receipts`, `transactions`, `cost_items`, `settings` — คงเดิม 100% ตามหลัก "ต่อยอด ไม่รื้อทั้งหมด"

---

## 2. Final Table Schema (Phase 1A/1B)

### `profiles` *(NEW)*
```sql
create table profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  full_name    text not null default '',
  role         text not null default 'sales'
               check (role in ('owner','admin','sales','designer','production','accounting')),
  is_active    boolean not null default false,  -- Rev.2: ต้องรอ Owner/Admin Activate ก่อน ไม่ default true
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- trigger: auto-insert profile ทุกครั้งที่มี auth.users แถวใหม่ (role='sales', is_active=false เสมอ)
create or replace function handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into profiles (id, full_name, role, is_active)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), 'sales', false);
  return new;
end; $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_auth_user();
```

**User Provisioning (Rev.2 — แก้จุดที่ 4):** สมัครบัญชีใหม่ผ่าน Supabase Auth ได้ตามปกติ (login ผ่าน) แต่ `profiles.is_active = false` เสมอโดย default — เข้าไม่ถึง Business Data/Server Action/RPC ใด ๆ จนกว่า Owner/Admin จะกด Activate จากหน้า `settings/users` (ตั้ง `is_active = true` + กำหนด role จริง) ไม่ทำ auto-elevate หรือให้สิทธิ์ Sales ทันทีที่สมัคร (แก้ปัญหา blanket seed ของ Rev.1)

### `brands` *(NEW)*
```sql
create table brands (
  id            uuid primary key default gen_random_uuid(),
  code          text unique not null,
  name          text not null,
  legal_name    text,
  address       text,
  tax_id        text,
  phone         text,
  email         text,
  logo_url      text,
  bank_account  jsonb,        -- { bank, account_name, account_no }
  theme         jsonb,        -- { primary_color, accent_color }
  footer_note   text,
  is_default    boolean not null default false,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
```

### `document_sequences` *(NEW)*
```sql
create table document_sequences (
  doc_type     text not null,      -- 'JOB' ใช้จริงใน 1B, อื่น ๆ (PAY/QT/INV/REC) จองไว้ให้ Phase ถัดไป
  period       text not null,      -- format 'YYMM' เช่น '2609'
  last_number  integer not null default 0,
  primary key (doc_type, period)
);

create or replace function next_number(p_doc_type text, p_period text, p_prefix text)
returns text language plpgsql as $$
declare v_num integer;
begin
  insert into document_sequences(doc_type, period, last_number)
  values (p_doc_type, p_period, 1)
  on conflict (doc_type, period)
  do update set last_number = document_sequences.last_number + 1
  returning last_number into v_num;
  return p_prefix || '-' || p_period || '-' || lpad(v_num::text, 4, '0');
end; $$;
```
Upsert เดียวจบ กันชนกันด้วย row lock ของ Postgres เอง ไม่ต้องคำนวณ `MAX()+1` ฝั่ง client อีกต่อไป (แก้ AS-IS ปัญหาข้อ 5)

### `job_orders` *(MODIFY — เพิ่มคอลัมน์)*
```sql
alter table job_orders
  add column job_status        text not null default 'Active'
              check (job_status in ('Active','On Hold','Completed','Cancelled')),
  add column payment_status    text not null default 'Unpaid'
              check (payment_status in ('Unpaid','Partially Paid','Paid')),
  add column artwork_status    text not null default 'Not Started'
              check (artwork_status in ('Not Started','Designing','Waiting Customer Approval','Revision','Approved')),
  add column production_status text not null default 'Waiting'
              check (production_status in ('Waiting','Preparing','In Production','QC','Ready to Deliver','Delivered')),
  add column next_action       text,
  add column quotation_id      uuid references quotations(id),
  add column assigned_to       uuid references profiles(id),
  add column is_urgent         boolean not null default false,
  add column artwork_due_date  date,
  add column problem_note      text,
  add column brand_id          uuid references brands(id),
  add column sales_subtotal    numeric(12,2),
  add column discount          numeric(12,2) not null default 0,
  add column sales_amount      numeric(12,2),   -- Ex VAT (subtotal - discount)
  add column vat_amount        numeric(12,2) not null default 0,
  add column sales_total       numeric(12,2),   -- Ex VAT + VAT = ยอดที่ลูกค้าต้องจ่ายจริง
  add column created_by        uuid references profiles(id);

alter table job_orders alter column invoice_id drop not null; -- ถ้ามี NOT NULL อยู่ (ยืนยันจริงตอน migrate)

-- Rev.2 เพิ่มใหม่: กันสร้าง Job ซ้ำจาก Quotation เดียวกันที่ระดับ DB (Duplicate Prevention ชั้นที่ 3)
create unique index job_orders_quotation_id_unique
  on job_orders(quotation_id)
  where quotation_id is not null;
  -- Quick Job (quotation_id = null) ไม่ถูกกระทบ สร้างได้ไม่จำกัดตามปกติ
```
คอลัมน์เดิมที่ **คงไว้** (KEEP): `id, code, customer_id, item_desc, total, deposit, due_date, note, created_at, qty, unit_price, invoice_id, updated_at, items(jsonb), image_url, document_date, design_detail, reference_url` — `items` jsonb คงไว้เป็น **Legacy fallback** สำหรับ Job เก่าที่ยัง migrate ขึ้น `job_order_items` ไม่ได้ (ดู section 6)

### `job_order_items` *(NEW)*
```sql
create table job_order_items (
  id             uuid primary key default gen_random_uuid(),
  job_order_id   uuid not null references job_orders(id) on delete cascade,
  seq            integer not null default 0,
  style_name     text,
  fabric_type    text,
  shirt_color    text,
  screen_color   text,
  technique      text,        -- silk_screen / dtf / embroidery / sublimation / other
  print_position text,
  color_count    integer,
  unit_price     numeric(12,2),
  note           text,
  created_at     timestamptz not null default now()
);
```

### `job_order_variants` *(NEW)*
```sql
create table job_order_variants (
  id                 uuid primary key default gen_random_uuid(),
  job_order_item_id  uuid not null references job_order_items(id) on delete cascade,
  size_label         text not null,     -- 'SS','S','M','L','XL','2XL' หรือกำหนดเองได้
  qty                integer not null default 0 check (qty >= 0),
  created_at         timestamptz not null default now()
);
```
จำนวนรวมของ Job = `SUM(job_order_variants.qty)` คำนวณตอน query (ไม่เก็บซ้ำเป็นคอลัมน์ใหม่บน `job_orders` — ใช้ `job_orders.qty` เดิมเป็นแค่ cache แสดงผลเร็ว อัปเดตพร้อมกันตอน save)

### `job_status_history` *(NEW)*
```sql
create table job_status_history (
  id             uuid primary key default gen_random_uuid(),
  job_order_id   uuid not null references job_orders(id) on delete cascade,
  field_changed  text not null,   -- job_status | payment_status | artwork_status | production_status | next_action
  previous_value text,
  new_value      text,
  note           text,
  changed_by     uuid references profiles(id),
  changed_at     timestamptz not null default now()
);
```

### `job_files` *(NEW)*
```sql
create table job_files (
  id              uuid primary key default gen_random_uuid(),
  customer_id     uuid references customers(id),
  job_order_id    uuid references job_orders(id) on delete cascade,
  file_type       text not null
                  check (file_type in ('artwork','mockup','reference','production','qc','customer_document','marketing')),
  file_name       text not null,
  drive_file_id   text,
  drive_folder_id text,
  url             text not null,
  uploaded_by     uuid references profiles(id),
  uploaded_at     timestamptz not null default now()
);
```

### `quotations` *(MODIFY — เพิ่มคอลัมน์เท่านั้น)*
```sql
alter table quotations
  add column brand_id uuid references brands(id),
  add column due_date date;
```
`status` เดิมคงค่าเดิมทั้งหมด (`รออนุมัติ, อนุมัติแล้ว, แปลงเป็น Invoice, ปฏิเสธ`) — ปุ่ม "ยืนยันรับงาน" ใหม่ตั้งค่าเป็น `'Confirmed'` (ค่าใหม่ เพิ่มเข้าไปในชุดที่ยอมรับได้ ไม่ลบค่าเดิม) เพื่อไม่ต้องแก้หน้า Quotation เดิมทั้งหมดในรอบนี้

### Status Compatibility Trigger *(NEW — Rev.2, Temporary เฉพาะช่วง Parallel Run)*

แก้จุดที่ 1: ระหว่าง Parallel Run หน้า Job Order เดิมยังแก้ `job_orders.status` (7 ค่าเดิม) ได้อยู่ แต่ไม่มีใคร sync ให้ 4-status ใหม่ตาม → เกิด Data Drift ถ้าเปิดดูใบเดียวกันจากหน้า V2 ต้องเห็นสถานะตรงกันเสมอ

```sql
create or replace function sync_legacy_status_to_v2()
returns trigger language plpgsql
security definer set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status then
    -- ใช้ Mapping เดียวกับ 012_backfill_job_orders_status.sql (ดู Architecture Rev.4 section 19)
    new.job_status        := case when new.status = 'ส่งงานแล้ว' then 'Completed' else 'Active' end;
    new.artwork_status    := case new.status
                                when 'รอมัดจำ'   then 'Not Started'
                                when 'รอออกแบบ'  then 'Designing'
                                else 'Approved' end;
    new.production_status := case new.status
                                when 'รอมัดจำ'      then 'Waiting'
                                when 'รอออกแบบ'     then 'Waiting'
                                when 'รอทำไฟล์'     then 'Preparing'
                                when 'สั่งของ'       then 'Preparing'
                                when 'กำลังสกรีน'    then 'In Production'
                                when 'แพ็คพร้อมส่ง'  then 'Ready to Deliver'
                                when 'ส่งงานแล้ว'    then 'Delivered'
                                else old.production_status end;

    insert into job_status_history (job_order_id, field_changed, previous_value, new_value, note, changed_by)
    values (new.id, 'job_status (legacy sync)', old.status, new.status, 'Auto-sync จากหน้า Job Order เดิม', auth.uid());
  end if;
  return new;
end; $$;

create trigger trg_sync_legacy_status_to_v2
  before update of status on job_orders
  for each row execute function sync_legacy_status_to_v2();
```

**วงจรชีวิตของ Trigger นี้**: สร้างพร้อม migration 1B-9 (`013`) ก่อนเปิด Parallel Run (ขั้นที่ 6 ใน section 6) → ทำงานตลอดช่วงที่หน้า Job Order เดิมยังใช้งานได้ → **DROP ทิ้งด้วย `015_drop_status_compat_trigger.sql` ทันทีที่หน้า Legacy เลิกใช้งาน/เป็น read-only แล้วเท่านั้น** (ขั้นที่ 9 ใน section 6) — ห้ามปล่อยให้ trigger นี้อยู่ถาวร เพราะจะบดบัง logic การเปลี่ยนสถานะที่ควรมาจาก `updateJobStatus()` Server Action ใน V2

### RPC `confirm_quotation_to_job()` *(NEW — หัวใจของ Phase 1B, Rev.2: เขียนใหม่ทั้งฟังก์ชัน)*

แก้จุดที่ 2 (RPC Security) และจุดที่ 3 (Duplicate Prevention) พร้อมกัน — หลักการ: **`SECURITY DEFINER` ต้องมี Authorization อยู่ในตัวฟังก์ชันเอง ห้ามพึ่ง Server Action อย่างเดียว** เพราะผู้ใช้ที่มี JWT ถูกต้องเรียก `supabase.rpc()` ตรงจาก client ได้เสมอ ข้าม Server Action ไปเลยก็ได้

```sql
create or replace function confirm_quotation_to_job(p_quotation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp   -- กัน search_path hijacking (บังคับตามหลัก Postgres SECURITY DEFINER)
as $$
declare
  v_profile          profiles%rowtype;
  v_quotation        quotations%rowtype;
  v_existing_job_id  uuid;
  v_job_id           uuid;
  v_code             text;
  v_period           text := to_char(now(), 'YYMM');
  v_item             jsonb;
begin
  -- ═══ 1) Authorization ภายใน RPC เอง (ห้ามข้าม แม้ Server Action เช็กมาแล้ว) ═══
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select * into v_profile from profiles where id = auth.uid();
  if not found or v_profile.is_active is not true then
    raise exception 'ACCOUNT_INACTIVE' using errcode = '28000';
  end if;

  if v_profile.role not in ('owner','admin','sales') then
    raise exception 'FORBIDDEN_ROLE' using errcode = '42501';
  end if;

  -- ═══ 2) Duplicate Prevention ชั้น A: ล็อก quotation row กัน concurrent request แข่งกันอ่าน ═══
  select * into v_quotation from quotations where id = p_quotation_id for update;
  if not found then
    raise exception 'QUOTATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- ═══ 3) Duplicate Prevention ชั้น B: มี Job ของ quotation นี้อยู่แล้วหรือยัง → idempotent, คืนของเดิม ═══
  select id into v_existing_job_id from job_orders where quotation_id = p_quotation_id limit 1;
  if v_existing_job_id is not null then
    return v_existing_job_id;   -- ไม่ error, ไม่สร้างซ้ำ — กดปุ่มซ้ำ/double-click ปลอดภัย
  end if;

  if v_quotation.status = 'Confirmed' then
    -- Quotation confirm ไปแล้วแต่หา Job ไม่เจอ = ผิดปกติ ไม่ควรสร้างซ้ำเงียบ ๆ
    raise exception 'QUOTATION_ALREADY_CONFIRMED_NO_JOB' using errcode = 'P0001';
  end if;

  v_code := next_number('JOB', v_period, 'JOB');

  insert into job_orders (
    code, customer_id, item_desc, quotation_id, brand_id,
    due_date, note, job_status,
    sales_subtotal, discount, sales_amount, vat_amount, sales_total,
    created_by
  ) values (
    v_code, v_quotation.customer_id, v_quotation.item_desc, v_quotation.id, v_quotation.brand_id,
    v_quotation.due_date, v_quotation.notes, 'Active',
    v_quotation.subtotal, v_quotation.discount,
    (v_quotation.subtotal - coalesce(v_quotation.discount,0)), v_quotation.vat_amount,
    (v_quotation.subtotal - coalesce(v_quotation.discount,0) + coalesce(v_quotation.vat_amount,0)),
    auth.uid()
  ) returning id into v_job_id;

  -- copy items + size matrix จาก quotations.items (jsonb) → job_order_items/variants
  for v_item in select * from jsonb_array_elements(coalesce(v_quotation.items, '[]'::jsonb))
  loop
    -- (รายละเอียด loop insert job_order_items + job_order_variants จาก v_item ตามโครงสร้าง items เดิม)
    null; -- placeholder ในระดับ Spec — เขียนจริงตอน implement
  end loop;

  update quotations set status = 'Confirmed' where id = p_quotation_id;

  insert into job_status_history (job_order_id, field_changed, previous_value, new_value, note, changed_by)
  values (v_job_id, 'job_status', null, 'Active', 'สร้างจาก Quotation ' || v_quotation.code, auth.uid());

  return v_job_id;

exception
  -- ═══ 4) Duplicate Prevention ชั้น C: Partial Unique Index เป็น safety net สุดท้าย ═══
  -- เผื่อ 2 request หลุดรอดผ่านชั้น A/B พร้อมกันจริง ๆ (race ระดับ microsecond) — insert ที่ 2 จะชน unique index
  -- แทนที่จะโยน error ให้ผู้ใช้ ให้ query กลับแล้วคืน Job ที่ถูกสร้างสำเร็จให้แทน (UI ไม่เห็นความต่าง)
  when unique_violation then
    select id into v_existing_job_id from job_orders where quotation_id = p_quotation_id limit 1;
    if v_existing_job_id is not null then
      return v_existing_job_id;
    end if;
    raise;  -- ถ้า unique_violation จากสาเหตุอื่นจริง ๆ (ไม่ใช่ quotation_id) ให้ error ออกไปตามปกติ
end;
$$;

-- ═══ DB-level Grant: จำกัดว่าใครเรียก RPC นี้ได้เลย (ชั้นที่ 3 ของ defense-in-depth) ═══
revoke all on function confirm_quotation_to_job(uuid) from public;
grant execute on function confirm_quotation_to_job(uuid) to authenticated;
-- anon เรียกไม่ได้เด็ดขาด; authenticated เรียกได้แต่ต้องผ่านเช็ก role/is_active ภายในฟังก์ชันข้างบนอีกชั้น
```

**หลักการที่ต้องใช้กับทุก Business-critical RPC ในอนาคต** (เช่น `record_job_payment()`, `issue_material_to_job()` ใน Phase 1D) — 4 ชั้นเสมอ:

| ชั้น | ทำอะไร | ตัวอย่างในฟังก์ชันนี้ |
|---|---|---|
| 1. UI Permission | ซ่อน/disable ปุ่มตาม role (UX เท่านั้น ไม่ใช่ security) | ปุ่ม "ยืนยันรับงาน" ซ่อนถ้า role = production |
| 2. Server Action Permission | `requireRole()` ก่อนเรียก RPC | `confirmQuotationToJob()` action เช็ก role ก่อน |
| 3. Database/RPC Authorization | เช็ก `auth.uid()`/`is_active`/`role` **ภายใน RPC เอง** + `REVOKE`/`GRANT` จำกัดว่าใครเรียกได้ | ส่วน "Authorization ภายใน RPC" ข้างบน |
| 4. RLS | Policy บนตารางที่ RPC เขียนถึง (กันแม้ RPC เอง insert ผิดจุด) | Policy บน `job_orders`/`job_order_items` section ถัดไป |

ข้าม Server Action เรียก RPC ตรงจาก client ได้เสมอ (เพราะ Supabase client มี JWT ของผู้ใช้) — **ชั้น 3 คือชั้นที่ปิดช่องโหว่นี้จริง ไม่ใช่ชั้น 1-2**

### RLS Policy (Phase 1A/1B, ตัวอย่างรูปแบบ)
```sql
-- ตัวอย่าง: job_orders
create policy job_orders_select on job_orders for select
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.is_active));

create policy job_orders_insert on job_orders for insert
  with check (exists (select 1 from profiles p where p.id = auth.uid()
              and p.role in ('owner','admin','sales') and p.is_active));

create policy job_orders_update on job_orders for update
  using (exists (select 1 from profiles p where p.id = auth.uid()
         and p.role in ('owner','admin','sales','designer','production') and p.is_active));
```
ใช้รูปแบบเดียวกันปรับ role list ต่อ operation สำหรับ `job_order_items`, `job_order_variants`, `job_status_history`, `job_files`, `brands` (read = ทุก role ที่ active, write = owner/admin เท่านั้นสำหรับ brands)

---

## 3. Final ERD สำหรับ Phase 1A/1B

```mermaid
erDiagram
    customers ||--o{ quotations : "has"
    customers ||--o{ job_orders : "has"
    brands ||--o{ quotations : "prints as (optional)"
    brands ||--o{ job_orders : "optional"
    quotations ||--o| job_orders : "confirm_quotation_to_job() (optional)"
    job_orders ||--o{ job_order_items : "has"
    job_order_items ||--o{ job_order_variants : "size x qty"
    job_orders ||--o{ job_files : "has"
    job_orders ||--o{ job_status_history : "log"
    profiles ||--o{ job_orders : "assigned_to / created_by"
    profiles ||--o{ job_status_history : "changed_by"
    profiles ||--o{ job_files : "uploaded_by"
    job_orders }o--o| invoices : "invoice_id (nullable, unchanged from AS-IS)"
```

ตารางที่มีอยู่แล้วและยังไม่แตะ (`invoices`, `customers`) ปรากฏใน ERD นี้แค่จุดที่เชื่อมกับของใหม่เท่านั้น — schema เต็มของทั้งระบบดูที่ Architecture Rev.4 section 14

---

## 4. Folder Structure (Phase 1A/1B)

```
cscreen/
├── app/
│   ├── (auth)/login/page.jsx                [KEEP — เพิ่ม logic redirect กลับถ้า login แล้ว]
│   ├── (dashboard)/
│   │   ├── layout.jsx                       [MODIFY — เรียก getSessionProfile() ฝั่ง server ก่อน render]
│   │   ├── joborder/
│   │   │   ├── page.jsx                     [MODIFY เป็น List View ใหม่ (Card มือถือ/Table desktop) เรียก listJobOrders()]
│   │   │   ├── new/page.jsx                 [NEW — ฟอร์ม Quick Job]
│   │   │   └── [id]/page.jsx                [NEW — Job Order Detail: Tab Overview/Product-Size/Artwork/Files/Activity]
│   │   ├── quotation/page.jsx               [MODIFY — เพิ่มปุ่ม "✅ ยืนยันรับงาน" + Brand selector, ฟอร์มอื่นเดิมไม่แตะ]
│   │   ├── production/page.jsx              [ไม่แตะใน 1B — ของเดิมยังทำงานได้ปกติ จะ refactor ใน Phase 1C]
│   │   ├── invoice|receipt|stock|stock-in|finance|cost|taxdocs|report|excel|supplier|customers/page.jsx
│   │   │                                    [ไม่แตะเลยใน 1A/1B — ใช้ lib/db.js เดิม 100%]
│   │   └── settings/brands/page.jsx         [NEW — CRUD Brand พื้นฐาน (เต็มรูปแบบ Phase 2), users/page.jsx [NEW — จัดการ role พื้นฐาน]
│   └── api/drive/...                        [KEEP ไม่แตะ]
├── lib/
│   ├── actions/                             [NEW — Server Actions, 'use server']
│   │   ├── auth.actions.ts                  [requireSession(), requireRole()]
│   │   ├── job-order.actions.ts             [confirmQuotationToJob, createQuickJob, updateJobStatus, listJobOrders, getJobOrder]
│   │   ├── quotation.actions.ts             [เฉพาะส่วนที่เกี่ยวกับ Confirm — ฟอร์มเดิมยังใช้ lib/db.js ต่อ]
│   │   ├── brand.actions.ts                 [listBrands, createBrand, updateBrand]
│   │   ├── profile.actions.ts               [listProfiles, updateRole — Owner/Admin เท่านั้น]
│   │   └── job-file.actions.ts              [uploadJobFile, listJobFiles]
│   ├── services/                            [NEW — pure business logic, ไม่แตะ Supabase ตรง]
│   │   ├── job-order.service.ts             [validate + orchestrate ก่อนเรียก repo/RPC]
│   │   ├── pricing.service.ts               [คำนวณ VAT/Discount/Snapshot — รวมจากที่เคย copy ซ้ำหลายหน้า (AS-IS ปัญหา #9)]
│   │   └── running-number.service.ts        [wrapper เรียก RPC next_number()]
│   ├── repositories/                        [NEW — เข้าถึง Supabase, 1 ไฟล์ต่อกลุ่มตาราง]
│   │   ├── job-order.repo.ts
│   │   ├── job-order-item.repo.ts
│   │   ├── quotation.repo.ts
│   │   ├── brand.repo.ts
│   │   └── profile.repo.ts
│   ├── supabase/
│   │   ├── server.ts                        [NEW — createServerClient (@supabase/ssr) ใช้ใน Server Actions เท่านั้น]
│   │   └── browser.ts                       [เดิมคือ lib/supabase.js — คงไว้สำหรับหน้าที่ยังไม่ migrate, ต้อง**ลบ hardcoded fallback key ออก** (AS-IS ปัญหา #3)]
│   ├── db.js                                [KEEP — หน้าที่ยังไม่ migrate (Invoice/Receipt/Stock/Finance/Cost) เรียกต่อได้ปกติ]
│   ├── drive.js / driveClient.js            [KEEP ไม่แตะ]
│   ├── shop.js                              [KEEP เป็น fallback ชั่วคราว จนกว่า Brand module เต็มรูปแบบ Phase 2 จะแทนที่ทั้งหมด]
│   └── docUtils.js                          [KEEP ไม่แตะ]
├── middleware.ts                            [MODIFY — matcher ครอบ (dashboard)/:path*, เช็ก session จริง, redirect /login]
└── supabase/
    └── migrations/
        ├── 20260915000001_profiles.sql
        ├── 20260915000002_seed_owner_profile.sql
        ├── 20260915000003_document_sequences.sql
        ├── 20260915000004_brands.sql
        ├── 20260920000001_job_orders_phase1b.sql
        ├── 20260920000002_job_order_items.sql
        ├── 20260920000003_job_order_variants.sql
        ├── 20260920000004_job_status_history.sql
        ├── 20260920000005_job_files.sql
        ├── 20260920000006_quotations_phase1b.sql
        ├── 20260920000007_rpc_confirm_quotation_to_job.sql
        ├── 20260920000008_backfill_job_orders_status.sql
        └── 20260920000009_rls_role_based.sql
```

**หลักการสำคัญ**: หน้าเดิมที่ยังไม่อยู่ใน Phase 1A/1B (Invoice/Receipt/Stock/Finance/Cost/Supplier/Customers/Production เดิม) **ไม่ถูกแตะเลย** ยังคง import `lib/db.js`/`lib/supabase.js` แบบเดิมทุกอย่าง — ระบบใช้งานคู่ขนานกันได้ระหว่าง Phase โดยไม่มี regression กับส่วนที่ยังไม่ migrate

---

## 5. Server Action / Service Boundary

**Layer**: `UI (Client Component)` → `Server Action ('use server')` → `Service (business logic + validation)` → `Repository (Supabase query / RPC call)` → `Supabase`

กฎการแบ่งชั้น:
- **Server Action**: รับ input จาก UI, เรียก `requireSession()`/`requireRole()` ก่อนเสมอ, ไม่มี business logic เอง แค่ประสาน Service แล้วคืนผลลัพธ์/error ที่ UI ใช้ได้ตรง ๆ
- **Service**: business logic ล้วน (คำนวณ, validate, ตัดสินใจ) — ไม่ import Supabase client ตรง ๆ เรียกผ่าน Repository เท่านั้น ทำให้ test ได้โดยไม่ต้องต่อ DB จริง
- **Repository**: เข้าถึง Supabase อย่างเดียว (select/insert/update/rpc) ไม่มี business logic

### รายการ Server Action ที่ต้องมีใน Phase 1A/1B

| Action | Input | Role ที่เรียกได้ | ทำอะไร |
|---|---|---|---|
| `requireSession()` | — | ทุกคนที่ login **และ `profiles.is_active = true`** | คืน session + profile หรือ throw/redirect ถ้าไม่มี session หรือยังไม่ถูก Activate (แยกข้อความ error ชัดเจนระหว่าง "ยังไม่ login" กับ "รอ Owner/Admin Activate") |
| `requireRole(roles[])` | roles ที่อนุญาต | — | helper เช็กหลัง `requireSession()` (จึงเช็ก `is_active` ผ่านมาแล้วเสมอ) |
| `confirmQuotationToJob(quotationId)` | quotation id | owner, admin, sales | เรียก RPC `confirm_quotation_to_job()`, คืน job_order id ใหม่ |
| `createQuickJob(input)` | customer_id (หรือ inline new customer), item_desc คร่าว ๆ, due_date, is_urgent | owner, admin, sales | insert `job_orders` (`quotation_id=null, invoice_id=null`), เรียก `next_number('JOB', period, 'JOB')` |
| `listJobOrders(filters)` | filter/status/search | ทุก role ที่ active | อ่าน `job_orders` join `job_order_items`/`job_order_variants` summary |
| `getJobOrder(id)` | job id | ทุก role ที่ active | อ่านรายละเอียดเต็ม + items/variants/files/history |
| `updateJobOrderItems(jobId, items[])` | รายการ item+size matrix | owner, admin, sales, designer | replace `job_order_items`/`job_order_variants` ของ job นั้น (transaction เดียว) |
| `updateJobStatus(jobId, field, newValue, note?)` | field ใน 4 status หรือ `next_action` | ตาม field (เช่น artwork_status = designer ทำได้, production_status = production ทำได้) | update คอลัมน์ + insert `job_status_history` แบบ atomic (RPC เล็กหรือ transaction ในตัว action) |
| `uploadJobFile(jobId, file, fileType)` | ไฟล์ + ประเภท | owner, admin, sales, designer, production | เรียก `/api/drive/upload` เดิม (ไม่แตะ) แล้ว insert `job_files` |
| `listJobFiles(jobId)` | job id | ทุก role ที่ active | query `job_files` |
| `listBrands()` / `createBrand()` / `updateBrand()` | — | read: ทุก role, write: owner/admin | CRUD `brands` |
| `listProfiles()` / `updateProfileRole(userId, role)` | — | owner, admin | จัดการ role พื้นฐาน (เต็มรูปแบบ Phase ถัดไปถ้าต้องเพิ่ม field) |

ตัวอย่างโครงโค้ด (ระดับ skeleton สำหรับตอน implement จริง):
```ts
// lib/actions/job-order.actions.ts
'use server'
import { requireRole } from './auth.actions'
import { confirmQuotationToJobService } from '@/lib/services/job-order.service'

export async function confirmQuotationToJob(quotationId: string) {
  const profile = await requireRole(['owner', 'admin', 'sales'])
  return confirmQuotationToJobService(quotationId, profile.id)
}
```
```ts
// lib/services/job-order.service.ts
import { rpcConfirmQuotationToJob } from '@/lib/repositories/job-order.repo'

export async function confirmQuotationToJobService(quotationId: string, actorId: string) {
  // validation เพิ่มเติมถ้าจำเป็น (เช่น เช็ก quotation.status ก่อนยิง RPC)
  return rpcConfirmQuotationToJob(quotationId)
}
```
```ts
// lib/repositories/job-order.repo.ts
import { createServerSupabase } from '@/lib/supabase/server'

export async function rpcConfirmQuotationToJob(quotationId: string) {
  const supabase = createServerSupabase()
  const { data, error } = await supabase.rpc('confirm_quotation_to_job', { p_quotation_id: quotationId })
  if (error) throw error
  return data as string
}
```

---

## 6. Migration / Cutover Plan

**หลักการ: Additive → Backfill → Parallel Run → Cutover ทีละโมดูล → Cleanup** (ห้าม Big Bang ตามที่ Architecture กำหนด)

| ขั้น | ทำอะไร | ผลกับผู้ใช้จริง |
|---|---|---|
| 1. Deploy Schema (1A) | รัน migration 001–004 บน Production DB นอกเวลาทำการ (001 มี `is_active default false`) | ไม่กระทบอะไรเลย (แค่เพิ่มตาราง/ฟังก์ชันใหม่) |
| 2. Deploy Auth Guard + Seed Owner | Deploy `middleware.ts` ใหม่ (เช็ก session + `is_active`) + รัน `002_seed_named_owner.sql` **ระบุ email เจ้าของร้านจริงชัดเจนในไฟล์** (Rev.2 — ไม่ auto-elevate ใครทั้งนั้น) | เจ้าของร้าน (email ที่ระบุ) ใช้งานต่อได้ปกติทันที ผู้ใช้อื่นที่ยังไม่ได้ seed จะ login ได้แต่เข้าถึงข้อมูลธุรกิจไม่ได้จนกว่า Owner จะ Activate — ต้องยืนยันก่อน deploy ว่าระบุ email ถูกคน |
| 3. Deploy Schema (1B) | รัน migration 005–011 (สร้างตาราง+RPC ใหม่ทั้งหมด รวม Unique Index กันซ้ำ, ALTER `job_orders`/`quotations` แบบเพิ่มคอลัมน์อย่างเดียว) | ไม่กระทบหน้าจอเดิมเลย — หน้า Job Order/Quotation เดิมยังอ่าน/เขียนคอลัมน์เดิมได้ปกติ (คอลัมน์ใหม่เป็น nullable/มี default) |
| 4. Backfill สถานะ | รัน `012_backfill_job_orders_status.sql` — map `status` เดิม (7 ค่า) → 4-status ใหม่ ตามตาราง Mapping ใน Architecture section 19 | ไม่กระทบ UI เดิม (คอลัมน์ใหม่แค่ถูกเติมค่า ไม่มีใครอ่านอยู่) |
| 5. เปิด Compatibility Trigger *(Rev.2 เพิ่มใหม่)* | รัน `013_create_status_compat_trigger.sql` **ก่อน**เข้าสู่ช่วง Parallel Run เสมอ (ต้องมาก่อนขั้น 7) | ตั้งแต่ขั้นนี้ ถ้าใครแก้ `status` จากหน้า Legacy → 4-status ใหม่ sync ตามอัตโนมัติ กัน Data Drift ระหว่างสองหน้าอยู่คู่กัน |
| 6. เปิด RLS ใหม่ | รัน `014_enable_rls_role_based.sql` — **จุดเสี่ยงที่สุด** ต้องทดสอบใน Staging ก่อนเสมอว่า Owner ที่ seed ไว้ในขั้น 2 ยังทำทุกอย่างได้เหมือนเดิม และผู้ใช้ที่ `is_active=false` เข้าอะไรไม่ได้จริง | ถ้าทำถูกต้อง ไม่กระทบผู้ใช้ที่ active อยู่แล้ว |
| 7. Deploy Job Order V2 (ขนานกับของเดิม) | Deploy `/joborder/new`, `/joborder/[id]` ใหม่ พร้อมกัน โดย **ยังไม่ลบ/ปิดหน้า Job Order เดิม** — ใช้ feature flag หรือ route แยกช่วงทดสอบ (เช่น `/joborder-v2` ชั่วคราว 1–2 สัปดาห์) — **Compatibility Trigger (ขั้น 5) ต้อง active อยู่ตลอดช่วงนี้** | ผู้ใช้ (เจ้าของร้าน) ทดสอบคู่ขนานได้จริงก่อนตัดสินใจ cutover โดยเปิดจากหน้าไหนก็เห็นสถานะตรงกัน |
| 8. Cutover | สลับ route หลัก `/joborder` ให้ชี้ไป Job Order V2 จริง, ย้ายหน้าเดิมไปเก็บสำรองไว้ (เผื่อ rollback ด่วน) หรือทำเป็น read-only | Job ใหม่ทุกใบสร้างผ่าน V2 ตั้งแต่จุดนี้ |
| 9. Legacy Job = Snapshot | Job เก่าที่มีอยู่ก่อน cutover: ถ้าข้อมูลใน `items` jsonb แปลงขึ้น `job_order_items`/`job_order_variants` ได้ปลอดภัย → แปลงจริง; ถ้าซับซ้อนเกินไป → คงเป็น **Legacy Snapshot อ่านอย่างเดียว** (ตามที่ Architecture section 19 อนุญาตไว้ชัดเจน) | Job เก่าเปิดดูได้ปกติ แก้ไขผ่าน UI ใหม่ไม่ได้ (ตามคาด) |
| 10. Monitor + Cleanup | เฝ้าดู error log/การใช้งานจริงอย่างน้อย 1–2 สัปดาห์ → เมื่อมั่นใจว่าไม่มีใครเข้าหน้า Legacy แล้ว **รัน `015_drop_status_compat_trigger.sql`** (ลบ Trigger ทิ้ง — Rev.2) → ค่อยพิจารณาลบโค้ด Job Order เดิมออกจริง | — |

**Rollback plan**: ทุกขั้นตอน 1–6 เป็น additive ล้วน → rollback คือ disable RLS policy ใหม่/route ใหม่กลับไปใช้ของเดิมได้ทันทีโดยไม่เสียข้อมูล (ไม่มีขั้นไหน DROP คอลัมน์เดิม, Compatibility Trigger เองก็ rollback ได้ด้วยการ DROP TRIGGER เฉย ๆ โดยไม่กระทบข้อมูล)

---

## 7. Test Cases สำคัญ

### Auth / Role / User Provisioning
1. ผู้ใช้ไม่ login เข้า `/joborder` ตรง ๆ → ต้อง redirect ไป `/login` (ไม่ใช่โหลด UI shell ว่างเหมือน AS-IS)
2. ผู้ใช้ role `sales` เรียก `updateProfileRole()` → ต้องถูกปฏิเสธ (เฉพาะ owner/admin)
3. ผู้ใช้ role `production` พยายาม insert `brands` ตรงผ่าน Supabase client (ข้าม Server Action) → RLS ต้องปฏิเสธ (ทดสอบว่า RLS ป้องกันจริง ไม่ใช่แค่ UI ซ่อนปุ่ม)
4. **(Rev.2)** สมัครบัญชีใหม่ (user ที่ไม่เคยมีมาก่อน) → login ผ่าน Supabase Auth สำเร็จ (Auth ทำงานได้ปกติ) แต่เรียก Server Action ใด ๆ ที่แตะ Business Data (เช่น `listJobOrders()`) หรือ RPC ใด ๆ ตรง ๆ → **ต้องถูกปฏิเสธหมดเพราะ `profiles.is_active = false`** จนกว่า Owner/Admin จะกด Activate
5. หลัง Owner กด Activate + ตั้ง role ให้ user ใหม่ → user นั้นเข้าถึงตามสิทธิ์ role ที่ได้รับได้ทันที ไม่ต้อง re-login
6. รัน `002_seed_named_owner.sql` แล้วเช็ก `profiles` ทั้งตาราง → ต้องมีแค่ email ที่ระบุไว้ในไฟล์เท่านั้นที่เป็น `role='owner', is_active=true`; user เดิมคนอื่น (ถ้ามี) ต้องยังเป็น default เดิม (`sales`, `is_active=false`) ไม่ถูก auto-elevate

### Running Number
7. ยิง `next_number('JOB','2609','JOB')` พร้อมกัน 10 ครั้งแบบ concurrent (จำลอง 2 คนสร้าง Job พร้อมกัน) → ต้องได้เลขไม่ซ้ำกันครบ 10 เลข ไม่มี error/collision (แก้ AS-IS ปัญหา race condition โดยตรง)
8. เดือนเปลี่ยน (period เปลี่ยนจาก `2609`→`2610`) → เลขเริ่มนับใหม่จาก 0001 ของ period ใหม่ ไม่ต่อจาก period เก่า

### Confirm Job Flow (RPC — Happy Path)
9. Quotation ที่มี items/size matrix ครบ → กด "ยืนยันรับงาน" → ได้ `job_orders` ใหม่ 1 ใบ พร้อม `job_order_items`/`job_order_variants` ตรงกับ Quotation ทุก field, `quotation_id` ลิงก์ถูกต้อง, `job_status_history` มี record แรกอัตโนมัติ
10. จำลอง error กลางทาง (เช่น insert `job_order_variants` fail เพราะ constraint) → ทั้ง transaction ต้อง rollback หมด (**ไม่มี Job Order ค้างครึ่ง ๆ กลาง ๆ ในระบบ**) — ทดสอบความเป็น atomic ของ RPC
11. Quotation ไม่มี `due_date` → flow ต้องถามแค่ 1 ช่องก่อนยืนยัน ไม่ error และ Job ที่สร้างต้องมี `due_date` ถูกต้อง

### RPC Security *(Rev.2 เพิ่มใหม่ — แก้จุดที่ 2)*
12. Role `production` หรือ `designer` เรียก `supabase.rpc('confirm_quotation_to_job', {...})` **ตรงจาก client (ข้าม Server Action ไปเลย)** → ต้องถูกปฏิเสธด้วย `FORBIDDEN_ROLE` (พิสูจน์ว่า RPC เช็ก role เองจริง ไม่ใช่พึ่ง Server Action)
13. User ที่ `profiles.is_active = false` (ยังไม่ถูก Activate) เรียก RPC นี้ตรง ๆ แม้ role จะเป็น `sales` → ต้องถูกปฏิเสธด้วย `ACCOUNT_INACTIVE`
14. Role `anon` (ไม่ login) เรียก RPC นี้ → ต้องถูกปฏิเสธที่ระดับ `GRANT`/`REVOKE` เลย (Postgres permission error) ก่อนจะเข้าไปถึง logic ภายในฟังก์ชันด้วยซ้ำ
15. Role `owner`/`admin`/`sales` ที่ active → เรียกได้ปกติตาม Happy Path (test 9)

### Duplicate Job Prevention *(Rev.2 ขยายเพิ่ม — แก้จุดที่ 3)*
16. กด "ยืนยันรับงาน" ซ้ำ 2 ครั้งติดกันเร็ว ๆ (double-click) จาก Quotation เดียวกัน → ต้องได้ `job_order_id` เดิมทั้ง 2 ครั้ง ไม่มี error, ไม่สร้าง Job ใบที่ 2 (ทดสอบชั้น B: idempotent check)
17. จำลอง concurrent request จริง (2 connection ยิง RPC พร้อมกันเป๊ะสำหรับ quotation เดียวกัน — เช่นใช้ `pg_sleep` หน่วง transaction แรกไว้ก่อน commit) → ต้องมี Job Order ถูกสร้างแค่ 1 ใบเท่านั้น ไม่ผ่าน constraint หลุดสองใบ (ทดสอบชั้น A ล็อก row + ชั้น C unique index ทำงานร่วมกัน)
18. พยายาม `INSERT INTO job_orders (quotation_id, ...) VALUES ('<quotation ที่มี job แล้ว>', ...)` ตรง ๆ ผ่าน SQL (ข้าม RPC ไปเลย จำลอง bug ในโค้ดอื่น) → ต้องโดน Partial Unique Index บล็อกด้วย `unique_violation`
19. สร้าง Quick Job หลายใบ (ที่ `quotation_id = null`) ติดกัน → ต้องสร้างได้ไม่จำกัดจำนวน ไม่โดน Unique Index บล็อก (ยืนยันว่า index เงื่อนไข `WHERE quotation_id IS NOT NULL` ไม่กระทบ Quick Job)

### Legacy Status Compatibility *(Rev.2 เพิ่มใหม่ — แก้จุดที่ 1)*
20. **Test หลักตามที่ขอ**: หลัง Backfill (ขั้น 4) และเปิด Compatibility Trigger (ขั้น 5) แล้ว → แก้ `status` ของ Job จากหน้า Job Order **เดิม** (เช่นเปลี่ยนจาก `'รอออกแบบ'` → `'กำลังสกรีน'`) → เปิด Job เดียวกันจากหน้า Job Order **V2** ทันที → `production_status`/`artwork_status`/`job_status` ต้องตรงกับ Mapping ของค่าใหม่ (`'กำลังสกรีน'` → `production_status = 'In Production'`) ไม่ใช่ค่าเก่าที่ backfill ไว้ตอนแรก
21. เปลี่ยนสถานะจากหน้า V2 (ผ่าน `updateJobStatus()`) → `status` (คอลัมน์เดิม) **ไม่จำเป็นต้อง sync กลับ** (ทิศทางเดียว: Legacy → V2 เท่านั้น ตามที่ต้องการป้องกัน Data Drift จากฝั่ง Legacy) — ยืนยันว่า Trigger ไม่ทำงานย้อนกลับ (`before update of status` เท่านั้น ไม่ trigger เมื่อ 4-status เปลี่ยน)
22. หลังรัน `015_drop_status_compat_trigger.sql` (Post-Cutover) → แก้ `status` จากหน้า Legacy (ถ้ายังเปิดอยู่) ต้อง **ไม่** sync ไปยัง 4-status อีกต่อไป (Trigger ถูกถอดออกจริง) — ใช้ยืนยันว่า cleanup สมบูรณ์

### Job Selling Price Snapshot
23. Confirm Job แล้ว → แก้ไข Quotation ต้นทาง (เปลี่ยนราคา/ส่วนลด) ภายหลัง → `job_orders.sales_total`/`sales_amount` **ต้องไม่เปลี่ยนตาม** (ยืนยัน Snapshot ทำงานจริง ไม่ใช่ dynamic reference)
24. `sales_amount` ที่ snapshot ต้อง = `sales_subtotal - discount` เป๊ะ, `sales_total` = `sales_amount + vat_amount` เป๊ะ ไม่มี rounding error เกิน 2 ตำแหน่งทศนิยม

### Quick Job
25. สร้าง Quick Job โดยไม่เลือก Quotation → `job_orders.quotation_id = null`, `invoice_id = null` แต่ Job ใช้งานได้ปกติทุกฟังก์ชัน (แก้ไข/เปลี่ยนสถานะ/แนบไฟล์) เหมือน Job ที่มาจาก Quotation
26. สร้าง Quick Job ให้ลูกค้าที่ยังไม่มีในระบบ (สร้าง Customer inline) → ต้องสร้าง `customers` record ใหม่และลิงก์ถูกต้องในทีเดียว

### Status Model
27. เปลี่ยน `production_status` ผ่าน `updateJobOrderStatus()` → ต้อง insert `job_status_history` 1 record ที่มี `previous_value`/`new_value`/`changed_by`/`changed_at` ถูกต้องเสมอ (ไม่มีทางเปลี่ยน status โดยไม่มี log)
28. พยายามเปลี่ยน status ของ Job ที่ `job_status = 'Cancelled'` หรือ `'Completed'` → ต้องถูกปฏิเสธ (read-only ตามที่ Architecture กำหนด section 7)
29. แก้ `next_action` (text อิสระ) → บันทึกได้โดยไม่บังคับกรอก, ค่าว่าง/null ต้องไม่ error

### Job Order Items / Size Matrix
30. บันทึก Size Matrix ที่มีหลาย style/สี พร้อมจำนวนต่อ size → `SUM(job_order_variants.qty)` ต้องตรงกับยอดรวมที่แสดงบนหน้า Overview เป๊ะ
31. ลบ 1 item ออกจาก Job (ที่มี variants ผูกอยู่) → `job_order_variants` ของ item นั้นต้องถูกลบตาม (`ON DELETE CASCADE`) โดยไม่กระทบ item อื่นในใบเดียวกัน

### Files
32. อัปโหลดไฟล์ Artwork ผ่าน `/api/drive/upload` เดิม → `job_files` ต้องมี record ใหม่ที่ `drive_file_id`/`url` ตรงกับไฟล์ที่อัปโหลดจริง, `file_type = 'artwork'`
33. ลูกค้าไม่มี `drive_folder_id` (edge case จาก AS-IS) → ระบบต้องมี fallback ที่ชัดเจน (ไม่ error เงียบแบบ AS-IS ปัญหาข้อ 12) — อย่างน้อยแจ้ง error ให้ผู้ใช้เห็น

### Backward Compatibility (Regression)
34. หลัง Deploy Phase 1A/1B ครบ → เปิดหน้า Invoice/Receipt/Stock/Finance/Cost เดิมทุกหน้า ต้องทำงานได้ **เหมือนเดิมทุกประการ** (นี่คือ test สำคัญที่สุดของ Phase นี้ เพราะเป็นหลักประกันว่า "ต่อยอด ไม่รื้อ" จริง)
35. Job Order เก่า (สร้างก่อน cutover) ที่ถูกจัดเป็น Legacy Snapshot → เปิดดูได้ครบถ้วน (read-only) ไม่ error, ปุ่มแก้ไขผ่าน UI ใหม่ต้องถูกซ่อน/disable อย่างชัดเจนพร้อมคำอธิบาย

---

## 8. ลำดับการ Coding (Step-by-step — ห้ามรัน Migration รวดเดียว)

ตามที่กำชับไว้: **ห้ามรัน migration ทั้งหมดรวดเดียวโดยไม่ตรวจแต่ละ Stage** — ลงมือทำเรียงตามนี้ แต่ละ Stage ต้องผ่าน Test ที่เกี่ยวข้องใน section 7 ก่อนไป Stage ถัดไปเสมอ:

| Stage | ขอบเขต | Migration ที่รัน | Test ที่ต้องผ่านก่อนไปต่อ |
|---|---|---|---|
| **Stage 1 — Phase 1A Foundation** | `profiles`, Auth Guard, `document_sequences`, `brands` | 001–004 | Test #1–8 (Auth/Role/User Provisioning, Running Number) |
| **Stage 2 — Phase 1B Schema** | ALTER `job_orders`/`quotations`, ตารางใหม่ทั้งหมด, Unique Index | 005–010 | ตรวจ schema ตรงตาม section 2 เป๊ะ, regression test #34 (หน้าเดิมต้องไม่พัง) |
| **Stage 3 — Phase 1B RPC + Security** | `confirm_quotation_to_job()` พร้อม Authorization ภายใน + REVOKE/GRANT | 011 | Test #9–19 (Confirm Job Happy Path, RPC Security, Duplicate Prevention) — **ห้ามข้าม Stage นี้ไป Backfill ก่อน Security Test ผ่านหมด** |
| **Stage 4 — Backfill + Compatibility** | Backfill สถานะเดิม, เปิด Compatibility Trigger | 012–013 | Test #20–22 (Legacy Status Compatibility) |
| **Stage 5 — RLS** | เปลี่ยน RLS เป็น role-based | 014 | Test #2–3 ซ้ำอีกรอบ (ยืนยัน RLS บังคับใช้จริงหลังเปลี่ยน policy) + Owner ต้องยังทำทุกอย่างได้ |
| **Stage 6 — Job Order V2 UI** | หน้า List/New/Detail ใหม่ (parallel run กับของเดิม) | — (ไม่มี migration ใหม่) | Test #23–33 (Price Snapshot, Quick Job, Status Model, Size Matrix, Files) + ทดสอบใช้งานคู่ขนานจริงกับเจ้าของร้าน |
| **Stage 7 — Cutover + Cleanup** | สลับ route หลัก, monitor, DROP Compatibility Trigger | 015 (แยกรันทีหลังสุด) | Test #35 (Legacy Snapshot อ่านได้) + เฝ้า error log ตามระยะเวลาที่กำหนดใน section 6 ก่อนรัน 015 |

แต่ละ Stage คือจุด checkpoint ที่หยุดตรวจได้จริง (deploy ทีละ Stage บน Staging ก่อนขึ้น Production เสมอ) — ถ้า Test ของ Stage ไหนไม่ผ่าน ให้แก้ให้ผ่านก่อน ไม่เดินหน้าไป Stage ถัดไป

---

## สถานะ

🔒 **Implementation Specification Phase 1A/1B — FROZEN** หลังแก้ 4 จุดตามรอบตรวจล่าสุด ไม่เพิ่ม Feature ใหม่อีก — เริ่ม Coding ได้ตามลำดับ Stage ใน section 8 ข้างบน (Phase 1A → Test → Phase 1B Schema/RPC → Test → Job Order V2 UI → Test → Cutover) ห้ามรัน Migration ทั้งหมดรวดเดียวโดยไม่ตรวจแต่ละ Stage
