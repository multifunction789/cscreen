# CSCREEN ERP V2 — Stage 3 Report: Phase 1B RPC + Security

> ขอบเขต: เฉพาะ Stage 3 ตาม Implementation Spec Rev.2 (FROZEN) section 8 — RPC `confirm_quotation_to_job()` พร้อม Authorization ภายใน + `REVOKE`/`GRANT` **เท่านั้น**
> **ยังไม่มีการรัน Migration ใด ๆ กับ Production Database จริง** — เช่นเดียวกับ Stage 1–2 ทุกอย่างในรายงานนี้ทดสอบกับ Postgres จำลองในสภาพแวดล้อมของผม (ไม่มี credential เข้าถึง Supabase Production ของร้าน โดยตั้งใจ ไม่เคยอ่านค่าใน `.env.local`/`.env.production`) ไฟล์ Migration แนบมาให้ท่านรันเองผ่าน Supabase Dashboard → SQL Editor
> **ตีความคำสั่ง "ลุยเลย"**: ดำเนินการต่อจาก Stage 2 (schema พร้อมแล้ว) เข้าสู่ Stage 3 ตาม Section 8 — สร้าง RPC coding งานเดียวที่ผมทำได้เองโดยไม่ต้องรอคำตอบจากท่าน **ยังไม่แตะ Backfill/Compatibility Trigger/RLS Cutover** (สงวนไว้ Stage 4-5) และยังไม่มี Server Action/UI เรียกใช้ RPC นี้จริง (Stage 6) — 2 จุดเปิดค้างเดิม (อีเมล Owner, `middleware.ts`) ยังไม่ถูกแตะเช่นเดิม เพราะไม่ใช่สิ่งที่ผมตัดสินใจแทนท่านได้

---

## 0. ผลการตรวจสอบก่อนแก้โค้ด/รัน Migration

| # | ตรวจอะไร | ผลตรวจ |
|---|---|---|
| 1 | ตรวจ Source/Schema ปัจจุบันอีกครั้งก่อนเริ่ม | ตรวจ Spec section 2 "RPC confirm_quotation_to_job()" (บรรทัด 273–371) ทีละบรรทัดเทียบกับ Schema จริงที่ Stage 1-2 สร้างไว้ — ทุกคอลัมน์ที่ RPC อ้างถึง (`job_orders`, `quotations`, `job_order_items`, `job_order_variants`, `job_status_history`, `profiles`, `document_sequences` ผ่าน `next_number()`) มีอยู่ครบตรงชื่อ ไม่มีจุดใดขาด |
| 2 | ชื่อ Function ชนของเดิมหรือไม่ | ตรวจแล้ว ไม่มี function ชื่อ `confirm_quotation_to_job` อยู่ก่อนในระบบจริง (ยืนยันจาก AS-IS + migration_v2-v9 เดิม) |
| 3 | Auth config | ไม่เกี่ยวข้องเพิ่มเติมจาก Stage 1 — RPC ใช้ `auth.uid()` ที่มีอยู่แล้วในสภาพแวดล้อม Supabase มาตรฐาน |
| 4 | Migration เดิมทั้งหมด กัน Drift | `migration_v20.sql` ต่อท้าย `migration_v19.sql` (Stage 2) พอดี ไม่มีเลขไฟล์ซ้ำ |
| 5 | ห้าม DROP/RENAME/ทำลายข้อมูลเดิม | `create or replace function` + `revoke`/`grant` เท่านั้น — **ไม่มี DDL แตะตารางใด ๆ เลยแม้แต่บรรทัดเดียว** (ไม่ ALTER/DROP/CREATE TABLE) เป็น migration ที่เพิ่ม logic ล้วน ๆ |
| 6 | Backup/Rollback พร้อม | Rollback script ทดสอบจริงแล้ว (หัวข้อ 6) — Backup เหมือนเดิมผมสั่งเองไม่ได้ ขอให้ทำตาม Checklist |

**หมายเหตุสำคัญ 1 จุดที่ต้องแจ้ง (ไม่ใช่ Schema ขัดแย้ง แต่เป็นส่วนที่ Spec ทิ้งไว้เป็น placeholder)**: Spec ต้นฉบับ section 2 บรรทัด 340-345 เขียน loop copy `quotations.items` (jsonb) → `job_order_items`/`job_order_variants` เป็น **placeholder เปล่า** (`null; -- placeholder ในระดับ Spec — เขียนจริงตอน implement`) โดยระบุไว้ชัดว่าให้ผมเขียน logic จริงตอน Stage นี้ — ผมเขียนโดยอ้างอิงโครงสร้าง `items` jsonb ที่ยืนยันจาก AS-IS เป๊ะ (`[{ desc, qty, price, amount, material_id?, sizes:{size:qty} }]`): แมป `desc`→`style_name`, `price`→`unit_price`, `material_id`(ถ้ามี)→เก็บไว้ใน `note`, และ loop `sizes` object ทุก key/value → 1 แถว `job_order_variants` ต่อ 1 size — รายละเอียดเต็มอยู่หัวข้อ 2

---

## 1. ไฟล์ที่สร้างทั้งหมด (Stage 3)

| ไฟล์ | ปลายทางในโปรเจกต์ | สถานะ |
|---|---|---|
| `migration_v20.sql` | `supabase/migration_v20.sql` | ✅ พร้อมรัน — RPC `confirm_quotation_to_job()` |
| `rollback_v20.sql` | `supabase/rollback_v20.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `STAGE3-DEPLOYMENT-REPORT.md` (ไฟล์นี้) | `docs/STAGE3-DEPLOYMENT-REPORT.md` | รายงานฉบับเต็ม |

**ต้องรัน Stage 1 (`v10`, `v12`, `v13`) และ Stage 2 (`v14`–`v19`) ให้เสร็จก่อนเสมอ** — RPC นี้อ้างถึงทุกตารางที่ Stage ก่อนหน้าสร้างไว้ (`profiles`, `document_sequences`→`next_number()`, `job_orders`, `job_order_items`, `job_order_variants`, `job_status_history`, `quotations.brand_id/due_date`)

**ไม่มีการแก้ไฟล์แอปพลิเคชันใด ๆ ในเครื่อง** — Stage 3 เป็น RPC + Security ล้วน ๆ ยังไม่มี Server Action/UI เรียกใช้จริง (Stage 6)

---

## 2. SQL Migration ที่สร้าง — สรุป

### `migration_v20.sql` — RPC `confirm_quotation_to_job(p_quotation_id uuid) returns uuid`

โครงสร้างตรงตาม Spec Rev.2 เป๊ะ — **4-Layer Defense-in-Depth** (Layer 3 คือส่วนที่ RPC นี้รับผิดชอบเอง, Layer 1-2-4 อยู่ใน Server Action/UI/RLS ที่ยังไม่สร้างใน Stage นี้):

1. **Authorization ภายในฟังก์ชันเอง** (ก่อนแตะข้อมูลใด ๆ): `auth.uid() is null` → `AUTH_REQUIRED`, ไม่มีแถว `profiles` หรือ `is_active != true` → `ACCOUNT_INACTIVE`, `role not in (owner,admin,sales)` → `FORBIDDEN_ROLE`
2. **Duplicate Prevention ชั้น A** (Row Lock): `select ... from quotations where id=... for update` ล็อกแถวกัน concurrent request แข่งกันอ่านค่าเดิม
3. **Duplicate Prevention ชั้น B** (Idempotent Check): มี `job_orders` ของ `quotation_id` นี้อยู่แล้ว → คืน id เดิมทันที ไม่ error ไม่สร้างซ้ำ (ปลอดภัยกับปุ่มกดซ้ำ/double-click)
4. Insert `job_orders` (คอลัมน์ตาม Spec เป๊ะ: `code, customer_id, item_desc, quotation_id, brand_id, due_date, note, job_status, sales_subtotal, discount, sales_amount, vat_amount, sales_total, created_by`) — `code` มาจาก `next_number('JOB', YYMM, 'JOB')` (เรียก RPC เดิมจาก Stage 1 ซ้อนกันในนี้ — authorization ของ `next_number()` ผ่านอัตโนมัติเพราะ caller เดียวกันที่ผ่าน check ของ `confirm_quotation_to_job()` มาแล้ว)
5. **Copy Items/Size Matrix** (เขียนใหม่จริงจาก placeholder — ดูหมายเหตุหัวข้อ 0): loop `jsonb_array_elements(quotations.items)` → insert `job_order_items` 1 แถวต่อ item, แล้ว loop `jsonb_each_text(item->'sizes')` → insert `job_order_variants` 1 แถวต่อ size — กัน error ด้วย `jsonb_typeof(...) = 'object'` guard และ `regexp_replace` ล้างค่า qty ที่อาจเป็น string ปนตัวอักษรก่อน cast เป็น integer
6. Update `quotations.status = 'Confirmed'`
7. Insert `job_status_history` record แรกอัตโนมัติ
8. **Duplicate Prevention ชั้น C** (Safety Net สุดท้าย, `exception when unique_violation`): เผื่อชั้น A/B หลุดรอดจาก race ระดับ microsecond จริง ๆ — query กลับแล้วคืน Job ที่ถูกสร้างสำเร็จแทนที่จะโยน error ให้ผู้ใช้เห็น (ถ้า unique_violation จากสาเหตุอื่นที่ไม่ใช่ quotation_id → error ออกไปตามปกติ)
9. `security definer`, `set search_path = public, pg_temp` (กัน search_path hijacking), `revoke all from public` + `grant execute to authenticated` เท่านั้น (`anon` เรียกไม่ได้เด็ดขาดที่ระดับ GRANT ก่อนเข้าถึง logic ภายในด้วยซ้ำ)

---

## 3. ผลกระทบต่อระบบเดิม

**ไม่กระทบเลย** — ยืนยันด้วยการตรวจโค้ดจริง + ทดสอบจริง:
- ไม่มี DDL แตะตารางใด ๆ ในไฟล์นี้เลย (เป็น `create or replace function` + `revoke`/`grant` เท่านั้น)
- ไม่มี Server Action/หน้าเว็บใดในระบบเรียกใช้ RPC นี้ในรอบนี้ (ปุ่ม "ยืนยันรับงาน" ของ Job Order V2 UI ยังไม่ถูกสร้าง — เป็นงาน Stage 6) จึงไม่มีทางถูกเรียกโดยไม่ตั้งใจ
- หน้า Quotation/Job Order เดิมทั้งหมดยังทำงานเหมือนเดิม 100% — ฟังก์ชันนี้แค่ "มีอยู่" รอถูกเรียกใช้ในอนาคต
- ผลข้างเคียงเดียวที่จะสังเกตได้ถ้า Query โดยตรง: ตาราง `pg_proc` มี function ใหม่ 1 ตัว — ผู้ใช้งานหน้าเว็บจริงไม่เห็นความต่างใด ๆ

---

## 4–5. Test ที่รัน และ ผลการรัน

**วิธีทดสอบ**: เหมือน Stage 1-2 — จำลอง Postgres 16 พร้อม mock `auth.users`/`auth.uid()`/roles ให้ตรงกับ Supabase จริง, สร้าง schema ให้ตรงกับสถานะหลัง Stage 1-2 ครบ (`migration_v10→v20` ตัวจริงเป๊ะ ๆ) แล้ว seed ข้อมูลทดสอบ: ผู้ใช้ 4 คนครอบคลุมทุก role/active combination ที่ Test ต้องการ (`owner`-active, `sales`-active, `production`-active, `sales`-inactive) และ Quotation 6 ใบครอบคลุมทุก edge case (มี items/size matrix จริงตามโครงสร้าง AS-IS, ไม่มี `due_date`, ถูก mark `Confirmed` แบบ orphan, สำหรับทดสอบ concurrency แยกเฉพาะ, สำหรับทดสอบ direct-SQL-bypass แยกเฉพาะ)

| Test Group | ครอบคลุม Test # (Spec section 7) | จำนวน | ผ่าน | ไม่ผ่าน |
|---|---|---|---|---|
| 1. Happy Path | #9 | 10 | 10 | 0 |
| 2. Atomicity | #10 | 4 | 4 | 0 |
| 3. due_date nullable pass-through | #11 (ส่วน DB-level) | 1 | 1 | 0 |
| 4. RPC Security | #12–15 | 5 | 5 | 0 |
| 5. Duplicate Job Prevention | #16–19 | 7 | 7 | 0 |
| **รวม** | **#9–19 ครบทุกข้อ** | **27** | **27** | **0** |

### รายละเอียดที่สำคัญ

- Confirm Quotation ที่มี items 2 รายการ + size matrix ครบ → ได้ `job_orders` 1 ใบ, `job_order_items` 2 แถวตรงกับ items array, `job_order_variants` รวม qty ถูกต้อง (40 = 30+10), `quotation_id` ลิงก์ถูก, `job_status_history` มี record แรก, quotation status เปลี่ยนเป็น `Confirmed` ✅ (Test #9)
- จำลอง error กลางทาง (บังคับให้ `code` ที่ `next_number()` จะ generate ชนกับแถวที่มีอยู่ก่อน) → **RPC ทั้งฟังก์ชัน rollback หมดจริง** ไม่มี `job_order_items` ค้าง, quotation ไม่ถูกเปลี่ยนเป็น `Confirmed`, ไม่มี `job_orders` ค้างครึ่ง ๆ กลาง ๆ — พิสูจน์ atomic จริง (เพราะ plpgsql function ทั้งก้อนอยู่ใน implicit transaction เดียว) ✅ (Test #10)
- Quotation ที่ `due_date IS NULL` → confirm ผ่านได้ปกติไม่ error, Job ที่ได้มี `due_date = NULL` ตรงตามค่าต้นทาง (การถามผู้ใช้ให้กรอก due_date ก่อนกดยืนยัน เป็นหน้าที่ของ Server Action/UI ใน Stage 6 ไม่ใช่ของ RPC ชั้นนี้) ✅ (Test #11 ส่วนที่ทดสอบได้ที่ระดับ DB)
- `role=production` เรียก RPC ตรงจาก client (จำลองข้าม Server Action) → ปฏิเสธด้วย `FORBIDDEN_ROLE` จริง (พิสูจน์ RPC เช็ก role เอง ไม่พึ่ง Server Action) ✅ (Test #12)
- User `is_active=false` (role=sales) เรียกตรง → ปฏิเสธด้วย `ACCOUNT_INACTIVE` ✅ (Test #13)
- `anon` เรียก RPC → ปฏิเสธที่ระดับ **GRANT** (permission denied) ก่อนเข้าถึง logic ภายในฟังก์ชันเลยด้วยซ้ำ ✅ (Test #14)
- `role=owner/sales` ที่ active → เรียกได้ปกติตาม Happy Path; และทดสอบเพิ่มว่า Quotation ที่ถูก mark `Confirmed` ไปแล้วแบบ orphan (ไม่มี Job จริงคู่กัน) → ถูกปฏิเสธด้วย `QUOTATION_ALREADY_CONFIRMED_NO_JOB` ไม่ใช่สร้างซ้ำเงียบ ๆ ✅ (Test #15)
- กดปุ่ม "ยืนยันรับงาน" ซ้ำ 2 ครั้งติดกันจาก Quotation เดียวกัน → ได้ `job_order_id` เดิมทั้ง 2 ครั้ง ไม่ error ไม่สร้าง Job ใบที่ 2 ✅ (Test #16)
- ยิง **5 concurrent request จริง (OS-level process พร้อมกันจริง)** ไปที่ Quotation ใหม่ใบเดียวกันพร้อมกัน → ได้ Job ถูกสร้างแค่ 1 ใบเท่านั้น ทุก request ที่เหลือได้ id เดิมกลับมา ไม่มี error หลุดไปถึงผู้ใช้เลยแม้แต่ request เดียว (ชั้น A ล็อก row + ชั้น C unique-index safety net ทำงานร่วมกันจริง) ✅ (Test #17)
- พยายาม `INSERT INTO job_orders (quotation_id, ...)` ตรง ๆ ผ่าน SQL ข้าม RPC ไปเลย (จำลอง bug จากโค้ดอื่นในอนาคต) บน `quotation_id` ที่ถูก RPC ใช้ไปแล้ว → โดน Partial Unique Index บล็อกด้วย `unique_violation` จริง ✅ (Test #18)
- สร้าง Quick Job (`quotation_id=null`) หลายใบติดกันหลังผ่านการทดสอบทั้งหมดข้างต้น → ยังสร้างได้ไม่จำกัดตามปกติ ไม่โดน Unique Index บล็อก ✅ (Test #19)

Log เต็มของการรันทดสอบ แนบเป็นไฟล์ `stage3_test_output.log` ให้ตรวจสอบได้

---

## 6. Rollback — วิธีคืนกลับ (ทดสอบจริงแล้ว)

รัน `rollback_v20.sql` — **ทดสอบจริงแล้วว่ารันสำเร็จไม่มี error** และลบ function ออกจนหมด (`pg_proc` หลัง rollback → 0 แถวตามคาด) — **หมายเหตุสำคัญ**: rollback นี้ **DROP FUNCTION เท่านั้น ไม่ลบข้อมูลที่ถูกสร้างไปแล้วจากการเรียก RPC จริง** (`job_orders`/`job_order_items`/`job_order_variants`/`job_status_history` ที่เกิดขึ้นแล้วยังอยู่ครบ — ทดสอบยืนยันแล้วว่าข้อมูลที่ทดสอบสร้างไว้ก่อน rollback ยังอยู่ครบ 5 แถวหลัง rollback) เพราะเป็นข้อมูลธุรกิจจริง ไม่ใช่ schema ที่ควรถูกลบอัตโนมัติ — ถ้าต้องการล้างข้อมูลทดสอบด้วยต้องลบเองแยกต่างหาก

**ก่อนรันจริงบน Production ขอให้ทำตาม Checklist นี้เสมอ**:
1. Backup ด้วยมือผ่าน Supabase Dashboard → Database → Backups ก่อนรัน `migration_v20.sql`
2. ต้องรัน Stage 1 (`v10`,`v12`,`v13`) และ Stage 2 (`v14`–`v19`) ให้เสร็จก่อนเสมอ — ไม่งั้น RPC สร้างไม่ได้ (function อ้างถึงตาราง/ฟังก์ชันที่ยังไม่มี)
3. หลังรัน `migration_v20.sql` แล้ว **ยังไม่มีใครเรียกใช้ RPC นี้ได้จริงจนกว่าจะมี Server Action/UI ใน Stage 6** จึงไม่มีความเสี่ยงต่อ Production แม้รันแล้วก็ตาม

---

## 7. สิ่งที่ยังไม่ได้ทำ (ตามขอบเขต Stage 3)

ตรงตาม "ยังไม่ทำ" ของ Stage 3 (สงวนไว้ Stage 4 เป็นต้นไป) ทุกข้อ:
- ❌ Backfill migration (map สถานะภาษาไทยเดิม → 4-status ใหม่ให้ถูกต้องจริงสำหรับ Job เก่าที่มีอยู่แล้ว)
- ❌ Legacy Status Compatibility Trigger (`sync_legacy_status_to_v2()`)
- ❌ RLS Cutover ของ `job_orders`/`quotations` (policy เดิม `using(true)` ยังอยู่ครบ)
- ❌ Server Action `confirmQuotationToJob()` (Layer 2 ของ Defense-in-Depth — ยังไม่สร้าง)
- ❌ Job Order V2 UI (ปุ่ม "ยืนยันรับงาน" — Layer 1, ยังไม่สร้าง)
- ❌ RLS Policy บนตารางที่ RPC เขียนถึง (Layer 4 — `job_orders`/`job_order_items` ฯลฯ ยังเป็น deny-all/policy เดิมตามที่วางไว้ Stage 2)

**2 จุดที่ยังเปิดค้างจาก Stage 1-2 (ยังไม่ได้รับคำตอบ จึงยังไม่ตัดสินใจแทน)**:
1. ⚠️ `middleware.ts`/Auth Guard — ยังไม่แตะเช่นเดิม
2. ⚠️ `migration_v11_seed_owner.TEMPLATE.sql` ยังรันไม่ได้ — ยังไม่ได้รับอีเมล Login จริงของเจ้าของร้าน

---

## 8. Deviation/Judgment Call จาก Spec ที่ต้องรายงาน

**จุดเดียว** (อธิบายไว้แล้วในหัวข้อ 0 และ 2): Spec ทิ้ง loop copy items/size matrix ไว้เป็น placeholder เปล่าโดยตั้งใจ ("เขียนจริงตอน implement") — ผมเขียน logic จริงโดยอ้างอิง**โครงสร้าง `items` jsonb ที่ตรวจยืนยันจาก AS-IS เท่านั้น** (`desc/qty/price/amount/material_id?/sizes:{size:qty}`) ไม่ได้เดาโครงสร้างเอง — แมป field ตรงไปตรงมาที่สุด (`desc`→`style_name`, `price`→`unit_price`) และเผื่อ edge case ที่ `sizes` อาจไม่ใช่ object (item เก่าบางใบ) ด้วย `jsonb_typeof` guard ไม่ error — **ไม่ใช่กรณี "Schema ไม่ตรงกับ Spec"** เพราะ Spec เว้นไว้ให้เขียนเองตามที่ระบุชัดเจนอยู่แล้ว จึงดำเนินการต่อและรายงานให้ทราบตามนี้ ไม่มีจุดอื่นที่เบี่ยงจาก Spec เลย
