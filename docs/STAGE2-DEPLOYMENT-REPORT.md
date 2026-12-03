# CSCREEN ERP V2 — Stage 2 Report: Phase 1B Schema

> ขอบเขต: เฉพาะ Stage 2 ตาม Implementation Spec Rev.2 (FROZEN) section 8 — ALTER `job_orders` (คอลัมน์ใหม่ + Unique Index), `job_order_items`, `job_order_variants`, `job_status_history`, `job_files`, ALTER `quotations` (`brand_id`/`due_date`) **เท่านั้น** — เป็น Schema-only ตามที่ระบุ
> **ยังไม่มีการรัน Migration ใด ๆ กับ Production Database จริง** — เช่นเดียวกับ Stage 1 ทุกอย่างในรายงานนี้ทดสอบกับ Postgres จำลองในสภาพแวดล้อมของผม (ไม่มี credential เข้าถึง Supabase Production ของร้าน โดยตั้งใจ ไม่เคยอ่านค่าใน `.env.local`/`.env.production`) ไฟล์ Migration แนบมาให้ท่านรันเองผ่าน Supabase Dashboard → SQL Editor
> **ตีความคำสั่ง "ลุยเลย"**: ดำเนินการต่อจาก Stage 1 (APPROVED + Security Fix แล้ว) เข้าสู่ Stage 2 ตาม Section 8 step-by-step — **ยังไม่แตะ RPC `confirm_quotation_to_job()` / Backfill / Compatibility Trigger / RLS Cutover** (สงวนไว้ Stage 3 เป็นต้นไป) และยังไม่ได้ตัดสินใจแทนท่านเรื่อง `middleware.ts`/Auth Guard หรืออีเมล Owner จริง — 2 จุดนี้ยังเปิดค้างเหมือนเดิม (ดูหัวข้อ 7)

---

## 0. ผลการตรวจสอบก่อนแก้โค้ด/รัน Migration

| # | ตรวจอะไร | ผลตรวจ |
|---|---|---|
| 1 | ตรวจ Source/Schema ปัจจุบันอีกครั้งก่อนเริ่ม | เช็ก `C:\Projects\cscreen\supabase\` ผ่าน device bridge — ยืนยัน `migration_v9.sql` ยังเป็นไฟล์ล่าสุด (842 bytes เท่าเดิม ไม่เปลี่ยน) ไม่มี `migration_v14.sql` ขึ้นไปอยู่ก่อน — ไม่มี Schema Drift ตั้งแต่ Stage 1 ส่งมอบ |
| 2 | ชื่อ Column ใหม่ชนของเดิมหรือไม่ | ตรวจ `job_orders`/`quotations` เดิมทั้งหมดจาก AS-IS — ไม่มีคอลัมน์ชื่อ `job_status/payment_status/artwork_status/production_status/next_action/quotation_id/assigned_to/brand_id/created_by/is_urgent/artwork_due_date/problem_note/sales_subtotal/discount/sales_amount/vat_amount/sales_total` (job_orders) หรือ `brand_id/due_date` (quotations) อยู่ก่อนแล้วแม้แต่ชื่อเดียว — ไม่ชนแน่นอน |
| 3 | Auth config | เหมือน Stage 1 — ไม่เกี่ยวข้องกับงาน Stage 2 (schema เท่านั้น ไม่มีการยุ่งกับ auth.users/trigger เพิ่ม) |
| 4 | Migration เดิมทั้งหมด กัน Drift | ใช้ convention เดิมต่อเนื่องจาก Stage 1 — `migration_v14.sql`…`migration_v19.sql` ต่อท้าย `migration_v13.sql` (brands) พอดี ไม่มีเลขไฟล์ซ้ำ |
| 5 | ห้าม DROP/RENAME/ทำลายข้อมูลเดิม | ทั้ง 6 ไฟล์เป็น `alter table ... add column if not exists` / `create table if not exists` ล้วน ๆ — **ไม่มี DROP COLUMN, ไม่มี RENAME, ไม่มี DROP TABLE เดิมแม้แต่บรรทัดเดียว** จุดเดียวที่มีคำว่า DROP คือ `alter table job_orders alter column invoice_id drop not null` ซึ่งตรวจแล้วเป็น no-op ปลอดภัย (ดูหัวข้อ 2) — ยืนยันด้วย `grep` ซ้ำว่าไม่มี `drop table`/`rename` ในไฟล์ทั้งหมด |
| 6 | Backup/Rollback พร้อม | Rollback script ครบทุกไฟล์ ทดสอบจริงแล้ว (หัวข้อ 6) — เรื่อง Backup เหมือน Stage 1 ผมสั่งเองไม่ได้ (ไม่มี credential) ขอให้ท่านทำตาม Checklist หัวข้อ 6 ก่อนรันจริง |

**สรุป**: ไม่พบ Schema จริงที่ขัดแย้งกับ Spec จุดใดเลย ดำเนินการต่อได้โดยไม่ต้องหยุดรอ — มี 1 จุด judgment call ที่รายงานไว้ในหัวข้อ 8 (ไม่ใช่ deviation จาก Spec เชิงเนื้อหา)

---

## 1. ไฟล์ที่สร้างทั้งหมด (Stage 2)

| ไฟล์ | ปลายทางในโปรเจกต์ | สถานะ |
|---|---|---|
| `migration_v14.sql` | `supabase/migration_v14.sql` | ✅ พร้อมรัน — ALTER `job_orders` (17 คอลัมน์ + Unique Index) |
| `rollback_v14.sql` | `supabase/rollback_v14.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `migration_v15.sql` | `supabase/migration_v15.sql` | ✅ พร้อมรัน — `job_order_items` |
| `rollback_v15.sql` | `supabase/rollback_v15.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `migration_v16.sql` | `supabase/migration_v16.sql` | ✅ พร้อมรัน — `job_order_variants` |
| `rollback_v16.sql` | `supabase/rollback_v16.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `migration_v17.sql` | `supabase/migration_v17.sql` | ✅ พร้อมรัน — `job_status_history` |
| `rollback_v17.sql` | `supabase/rollback_v17.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `migration_v18.sql` | `supabase/migration_v18.sql` | ✅ พร้อมรัน — `job_files` |
| `rollback_v18.sql` | `supabase/rollback_v18.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `migration_v19.sql` | `supabase/migration_v19.sql` | ✅ พร้อมรัน — ALTER `quotations` (`brand_id`, `due_date`) |
| `rollback_v19.sql` | `supabase/rollback_v19.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `STAGE2-DEPLOYMENT-REPORT.md` (ไฟล์นี้) | `docs/STAGE2-DEPLOYMENT-REPORT.md` | รายงานฉบับเต็ม |

**ลำดับการรันบน Production ต้องเป็น**: `migration_v14.sql` → `v15` → `v16` → `v17` → `v18` → `v19` (เรียงตาม dependency — v14 ต้องมาก่อนเสมอเพราะ v15/v17/v18 อ้าง FK ถึง `job_orders`, v16 อ้างถึง `job_order_items` จาก v15) **ต้องรัน `migration_v10.sql`/`migration_v13.sql` (Stage 1) ไปแล้วก่อน** เพราะ v14/v17/v18 มี FK อ้างถึง `profiles`/`brands`

**ไม่มีการแก้ไฟล์แอปพลิเคชันใด ๆ ในเครื่อง** (`app/`, `lib/`, `components/` ฯลฯ) — Stage 2 เป็น Schema ล้วน ๆ ตามที่ระบุ ไม่มี Server Action/RPC/UI ใน Stage นี้

---

## 2. SQL Migration ที่สร้าง — สรุปแต่ละไฟล์

### `migration_v14.sql` — ALTER `job_orders`
เพิ่ม 17 คอลัมน์ใหม่ทั้งหมดในครั้งเดียว (ตามที่ Spec ระบุไว้ว่าให้เพิ่มพร้อมกันแม้ UI/Workflow เต็มรูปแบบจะมาใน Phase ถัดไป เพื่อไม่ต้อง ALTER ตารางซ้ำ):
- **4-Status Model**: `job_status`/`payment_status`/`artwork_status`/`production_status` — ทุกตัว `NOT NULL` + `DEFAULT` + `CHECK` list ค่าที่ถูกต้อง — แถวเดิมทุกแถวถูกเติม default ทันที (`Active`/`Unpaid`/`Not Started`/`Waiting`) **ยังไม่ใช่การ map จาก status เดิมที่ถูกต้อง** (การ map จริงเป็นงาน Backfill migration ใน Stage 4)
- `next_action` — text, nullable, ไม่มีค่าบังคับ (FINAL REQUIREMENT ตาม Architecture Rev.4 fix ข้อ 2)
- FK ใหม่ 4 ตัว: `quotation_id`→quotations, `assigned_to`→profiles, `brand_id`→brands, `created_by`→profiles — **ทุกตัวใช้ `ON DELETE SET NULL`** (ดู judgment call หัวข้อ 8)
- `is_urgent`(bool, default false)/`artwork_due_date`(date)/`problem_note`(text)
- Job Selling Price Snapshot 5 คอลัมน์: `sales_subtotal`/`discount`/`sales_amount`/`vat_amount`/`sales_total` — `discount`/`vat_amount` มี default 0, ที่เหลือ nullable (จะถูกเติมค่าจริงตอน Confirm Job ใน Stage 3)
- `alter column invoice_id drop not null` — ตรวจแล้วเป็น **no-op ปลอดภัย** เพราะ `invoice_id` ไม่เคยมี NOT NULL ระดับ DB มาก่อน (เป็นแค่ required ฝั่ง React form) ใส่ไว้ให้ตรง Spec ชัดเจน/กันไว้อนาคต
- **Duplicate Job Prevention ชั้นที่ 3**: `create unique index ... on job_orders(quotation_id) where quotation_id is not null` — partial unique index เตรียมไว้ให้ RPC Stage 3 ใช้ (ยังไม่มี RPC เรียกตอนนี้) Quick Job (`quotation_id=null`) ไม่ถูกกระทบ สร้างได้ไม่จำกัด — **ทดสอบยืนยันแล้ว** (Test Group D)

### `migration_v15.sql` — `job_order_items`
ตารางรายการสินค้า/แบบต่อ Job (1 Job มีได้หลาย item) — FK `job_order_id` → `job_orders` **`ON DELETE CASCADE`** (ตั้งใจ ต่างจาก FK อื่นที่ใช้ SET NULL เพราะ item เป็น child แท้ของ job ไม่มีความหมายถ้า job หลักถูกลบ) — RLS เปิดใช้ ไม่มี policy (deny-all จนกว่าจะถึง Stage 6)

### `migration_v16.sql` — `job_order_variants`
Size Matrix ของแต่ละ item — FK `job_order_item_id` → `job_order_items` `ON DELETE CASCADE` — RLS เปิดใช้ ไม่มี policy

### `migration_v17.sql` — `job_status_history`
Audit log การเปลี่ยนสถานะ/next_action — FK `job_order_id`→`job_orders` `ON DELETE CASCADE`, `changed_by`→`profiles` `ON DELETE SET NULL` — RLS เปิดใช้ ไม่มี policy (เขียนผ่าน RPC/Server Action เท่านั้นใน Stage ถัดไป ไม่มี client เขียนตรง)

### `migration_v18.sql` — `job_files`
Metadata Index ของไฟล์ (Google Drive ยังเป็น source of truth จริง — การอัปโหลดปัจจุบันยัง 100% เหมือนเดิม เก็บ URL ใน `items` jsonb) — FK `job_order_id`→`job_orders` `ON DELETE CASCADE`, `customer_id`→`customers` `ON DELETE SET NULL`, `uploaded_by`→`profiles` `ON DELETE SET NULL` — RLS เปิดใช้ ไม่มี policy

### `migration_v19.sql` — ALTER `quotations`
เพิ่ม `brand_id`(FK→brands, `ON DELETE SET NULL`, nullable) และ `due_date`(date, nullable) — ไม่มี default ที่กระทบแถวเดิม — status เดิม (`รออนุมัติ`/`อนุมัติแล้ว`/ฯลฯ) **ไม่ถูกแตะ** ในไฟล์นี้เลย

---

## 3. ผลกระทบต่อระบบเดิม

**ไม่กระทบการทำงานของหน้าเว็บเดิมเลย** — ยืนยันด้วยการตรวจโค้ดจริง + ทดสอบจริงกับข้อมูลจำลองที่ตรงกับ production:
- หน้า Job Order/Quotation/Invoice เดิมทั้งหมดยังอ่าน/เขียนแค่คอลัมน์เดิม (`status`, `total`, `deposit`, `items` jsonb ฯลฯ) เหมือนเดิมทุกประการ — ไม่รู้จักคอลัมน์ใหม่เลย เพราะไม่มีการแก้โค้ดแอปในรอบนี้
- คอลัมน์ใหม่ทุกตัวเป็น `ADD COLUMN IF NOT EXISTS` (ไม่ DROP/RENAME ของเดิม) และคอลัมน์ NOT NULL ใหม่ทุกตัวมี DEFAULT กำหนดไว้ → แถวเดิมทุกแถวผ่าน constraint ทันทีไม่มี error — **ทดสอบยืนยันแล้วจริงกับข้อมูล 2 Job Order + 2 Quotation ที่จำลองเหมือนของจริง (status ภาษาไทยเดิม `กำลังสกรีน`/`ส่งงานแล้ว`/`อนุมัติแล้ว`/`รออนุมัติ`)** ว่าไม่มีข้อมูลหายหรือถูกแก้ (Test Group A)
- RLS policy เดิมของ `job_orders`/`quotations` (`auth_all_job_orders`/`auth_all_quotations`, `using(true)` สำหรับ `authenticated`) **ไม่ถูกแตะ/ไม่ถูกลบ/ไม่ถูกแก้เลย** — ทดสอบยืนยันว่ายังอ่าน/เขียนได้ปกติหลังรัน Stage 2 ครบ (Test Group G)
- ตารางใหม่ 4 ตาราง (`job_order_items`/`job_order_variants`/`job_status_history`/`job_files`) ยังไม่มีจุดใดในแอปเขียนถึง — ปิด RLS แบบ deny-all ไว้ก่อน (0 policy) จึงไม่มีทางถูกอ่าน/เขียนผ่าน client โดยไม่ตั้งใจ
- ผลข้างเคียงเดียวที่จะสังเกตได้ถ้าดู schema ตรง ๆ: `job_orders` มีคอลัมน์เพิ่มขึ้น 17 คอลัมน์ และ index ใหม่ 1 ตัว — แต่ผู้ใช้งานหน้าเว็บจริงจะไม่เห็นความต่างใด ๆ เพราะ UI ยังไม่ถูกแก้

---

## 4–5. Test ที่รัน และ ผลการรัน

**วิธีทดสอบ**: เหมือน Stage 1 — จำลอง Postgres 16 พร้อม mock `auth.users`/`auth.uid()`/roles ให้ตรงกับ Supabase จริง จากนั้น **สร้างตาราง `customers`/`invoices`/`quotations`/`job_orders` จำลองให้ตรงกับ schema จริงปัจจุบันเป๊ะ** (อ้างอิง `schema.sql`+`migration_v2/v3/v5/v8/v9.sql`) พร้อม seed ข้อมูล legacy จำลอง 2 Job Order (status ภาษาไทยเดิม คนละค่ากัน) + 2 Quotation (status คนละค่ากัน) แล้ว**รันไฟล์ Migration ตัวจริง `migration_v10→v19` เป๊ะ ๆ** (ไฟล์เดียวกับที่แนบให้ท่าน) ก่อนยิง Test — ผลลัพธ์นี้คือพฤติกรรมจริงของ SQL ที่เขียน ไม่ใช่การเดา

| Test Group | จำนวน Test | ผ่าน | ไม่ผ่าน |
|---|---|---|---|
| A. No Data Loss บนแถว Legacy เดิม | 7 | 7 | 0 |
| B. Backfill ค่า Default คอลัมน์ NOT NULL ใหม่ถูกต้อง | 9 | 9 | 0 |
| C. `invoice_id` ยัง nullable จริง | 2 | 2 | 0 |
| D. Partial Unique Index (`quotation_id`) ทำงานถูกต้อง | 3 | 3 | 0 |
| E. FK Insert + Cascade Delete ของตารางลูกใหม่ | 7 | 7 | 0 |
| F. RLS Lockdown (0 policy) บนตารางใหม่ 4 ตาราง | 10 | 10 | 0 |
| G. RLS เดิมของ `job_orders`/`quotations` ยังทำงานปกติ | 5 | 5 | 0 |
| H. FK `brand_id` จาก `job_orders`/`quotations` ใช้งานได้ | 2 | 2 | 0 |
| **รวม** | **46** | **46** | **0** |

### รายละเอียดที่สำคัญ

- แถว Legacy เดิมทั้ง 2 Job Order + 2 Quotation: `status`/`total`/`deposit` **ไม่เปลี่ยนแม้แต่ค่าเดียว** หลัง ALTER ✅
- คอลัมน์ 4-status ใหม่บนแถวเดิม: backfill ถูกต้องตาม default ที่กำหนด (`Active`/`Unpaid`/`Not Started`/`Waiting`/`is_urgent=false`/`discount=0`/`vat_amount=0`) — `next_action`/`quotation_id` เป็น `NULL` ถูกต้อง (ไม่ถูกบังคับใส่ค่า) ✅
- Insert แถวใหม่โดยไม่ระบุ `invoice_id` (`null`) → สำเร็จ ยืนยัน nullable จริงที่ระดับ DB ✅
- Insert `job_orders` 2 แถวที่ `quotation_id` เดียวกัน → **แถวที่ 2 ถูกบล็อกด้วย unique constraint violation ทันที** ในขณะที่ insert หลายแถวด้วย `quotation_id=null` (Quick Job) ทำได้ไม่จำกัด ✅
- Insert `job_order_items` อ้าง `job_order_id` จริง → สำเร็จ, insert `job_order_variants` อ้าง `job_order_item_id` จริง → สำเร็จ ✅
- ลบ `job_order_items` → `job_order_variants` ที่อ้างถึงหายตาม (CASCADE) ✅ / ลบ `job_orders` → `job_order_items`+`job_status_history`+`job_files` ที่อ้างถึงหายตามหมด (CASCADE) ✅
- ตารางใหม่ทั้ง 4 ตาราง: เปิด RLS จริง, มี **0 policy** จริง, `anon`/`authenticated` เห็นแถว 0 แถวเสมอ (พฤติกรรม deny-all ที่ถูกต้องของ Postgres เมื่อเปิด RLS แต่ไม่มี policy — ไม่ error แต่ผลลัพธ์คือมองไม่เห็นข้อมูลเลย), `authenticated` insert ก็ถูกบล็อกเช่นกัน (ไม่มี policy ผ่าน WITH CHECK) ✅
- Policy เดิม `auth_all_job_orders`/`auth_all_quotations` ยังอยู่ครบ, `authenticated` ยัง select/insert `job_orders` ได้ปกติ, `anon` ยังเข้าไม่ได้เหมือนเดิม — พิสูจน์ Stage 2 ไม่ได้ไปรบกวน RLS เดิมแม้แต่นิดเดียว ✅
- Insert/Update `job_orders`/`quotations` โดยอ้าง `brand_id` จริงจากตาราง `brands` (Stage 1) → สำเร็จ พิสูจน์ FK เชื่อมข้าม Stage ถูกต้อง ✅

Log เต็มของการรันทดสอบ แนบเป็นไฟล์ `stage2_test_output.log` ให้ตรวจสอบได้

---

## 6. Rollback — วิธีคืนกลับ (ทดสอบจริงแล้ว)

รันย้อนลำดับ `rollback_v19.sql` → `rollback_v18.sql` → `rollback_v17.sql` → `rollback_v16.sql` → `rollback_v15.sql` → `rollback_v14.sql` — **ทดสอบจริงแล้วว่ารันสำเร็จไม่มี error ทุกไฟล์ และลบทุกอย่างที่ Stage 2 เพิ่มออกจนหมด ไม่เหลือค้าง** (ตรวจด้วย query `pg_tables`/`pg_indexes`/`information_schema.columns` หลัง rollback ครบ → ว่างเปล่าตามคาดทั้งตารางใหม่ 4 ตาราง, unique index, และคอลัมน์ใหม่ทั้ง 17+2 คอลัมน์) และ**ยืนยันข้อมูล Legacy เดิมที่เหลืออยู่ (แถวที่ไม่ได้ถูกลบระหว่าง Test Group E) ยังอยู่ครบถูกต้องหลัง rollback** — `rollback_v14.sql` มีหมายเหตุชัดเจนว่า `invoice_id` จะไม่ถูกคืนเป็น NOT NULL (เพราะไม่เคยเป็น NOT NULL จริงตั้งแต่แรก ตามที่ตรวจยืนยันในหัวข้อ 2)

**ก่อนรันจริงบน Production ขอให้ทำตาม Checklist นี้เสมอ** (ผมให้ไม่ได้เพราะไม่มี credential):
1. Backup ด้วยมือผ่าน Supabase Dashboard → Database → Backups ก่อนรัน `migration_v14.sql` เป็นไฟล์แรกของ Stage 2
2. รันทีละไฟล์ตามลำดับ `v14→v15→v16→v17→v18→v19` ไม่รันรวดเดียวหลายไฟล์พร้อมกัน — ตรวจผลทุกครั้งก่อนไปไฟล์ถัดไป
3. ถ้าเกิดปัญหาไม่คาดคิดระหว่างทาง ให้หยุดแล้วรัน rollback เฉพาะไฟล์ล่าสุดที่รันไปก่อน ไม่ต้อง rollback ทั้งหมดถ้าไฟล์ก่อนหน้าไม่มีปัญหา
4. ต้องรัน Stage 1 (`v10`, `v13`) ให้เสร็จก่อนเสมอ — `migration_v14`/`v17`/`v18` มี FK อ้างถึง `profiles`/`brands`

---

## 7. สิ่งที่ยังไม่ได้ทำ (ตามขอบเขต Stage 2)

ตรงตาม "ยังไม่ทำ" ของ Stage 2 (สงวนไว้ Stage 3 เป็นต้นไป) ทุกข้อ:
- ❌ RPC `confirm_quotation_to_job()` (ออกแบบครบใน Spec FROZEN แล้ว แต่ยังไม่สร้างเป็น migration จริง)
- ❌ Backfill migration (map สถานะภาษาไทยเดิม → 4-status ใหม่ให้ถูกต้องจริง — ตอนนี้แถวเดิมยังเป็นแค่ default ตายตัว ยังไม่ตรงความหมายจริง)
- ❌ Legacy Status Sync Compatibility Trigger
- ❌ RLS Cutover ของ `job_orders`/`quotations` (policy เดิม `using(true)` ยังอยู่ครบ ไม่ถูกแทนที่)
- ❌ Job Order V2 UI / Server Action ใด ๆ

**2 จุดที่ยังเปิดค้างจาก Stage 1 (ยังไม่ได้รับคำตอบ จึงยังไม่ตัดสินใจแทน)**:
1. ⚠️ `middleware.ts`/Auth Guard — ยังไม่แตะในรอบนี้เช่นกัน (Stage 2 ระบุเฉพาะ Schema ไม่ได้เอ่ยถึง Auth Guard)
2. ⚠️ `migration_v11_seed_owner.TEMPLATE.sql` ยังรันไม่ได้ — ยังไม่ได้รับอีเมล Login จริงของเจ้าของร้าน

---

## 8. Deviation/Judgment Call จาก Spec ที่ต้องรายงาน

**จุดเดียว**: Spec section 2 (Final Table Schema) ตัวอย่าง DDL ที่ยกไว้สำหรับ FK ใหม่บางตัวไม่ได้เขียน `ON DELETE` clause กำกับไว้ชัดเจนในทุกบรรทัด (เป็นตัวอย่างประกอบ ไม่ใช่ DDL สมบูรณ์ทุกตัวอักษร) — ผมตรวจ **ทุก FK ที่มีอยู่เดิมในระบบจริง** (11 ตารางเดิม) พบว่าโปรเจกต์นี้ใช้ `ON DELETE SET NULL` เป็น convention เดียวกันทุกจุดโดยไม่มีข้อยกเว้น จึงยึด convention เดิมนี้กับ FK ใหม่ทั้งหมดใน Stage 2 เพื่อความสอดคล้อง **ยกเว้น 3 จุดที่เป็นความสัมพันธ์ parent-child แท้ (ลบพ่อแล้วลูกไม่มีความหมายอีกต่อไป)** ซึ่งผมใช้ `ON DELETE CASCADE` แทนโดยเจตนา และระบุเหตุผลกำกับไว้ในคอมเมนต์ของแต่ละไฟล์ migration ด้วย:
- `job_order_items.job_order_id` → CASCADE (item ไม่มีความหมายถ้า job หลักถูกลบ)
- `job_order_variants.job_order_item_id` → CASCADE (variant ไม่มีความหมายถ้า item ถูกลบ)
- `job_status_history.job_order_id` / `job_files.job_order_id` → CASCADE (audit log/ไฟล์ผูกกับ job โดยตรง ไม่ควรกลายเป็น orphan record ลอยอยู่)

FK อื่นทั้งหมด (`quotation_id`, `assigned_to`, `brand_id`, `created_by`, `changed_by`, `uploaded_by`, `customer_id` ใน `job_files`) ใช้ `ON DELETE SET NULL` ตาม convention เดิมของโปรเจกต์ — **ไม่มีจุดไหนที่เนื้อหา Schema ขัดแย้งกับ Spec เอง** เป็นเพียงการเติมรายละเอียดที่ Spec ไม่ได้ระบุชัดในทุกบรรทัดให้สอดคล้องกับของจริงในระบบ จึงไม่ใช่กรณี "Schema ไม่ตรงกับ Spec" ที่ต้องหยุดรอ — ดำเนินการต่อและรายงานให้ทราบตามนี้
