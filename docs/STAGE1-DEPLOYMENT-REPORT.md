# CSCREEN ERP V2 — Stage 1 Report: Phase 1A Database Foundation

> ขอบเขต: เฉพาะ Stage 1 ตาม Implementation Spec Rev.2 (FROZEN) section 8 — `profiles`, Named Owner Seed, `document_sequences` + `next_number()`, `brands` เท่านั้น
> **ยังไม่มีการรัน Migration ใด ๆ กับ Production Database จริง** — ทุกอย่างในรายงานนี้ทดสอบกับ Postgres จำลองในสภาพแวดล้อมของผม (ไม่มี credential เข้าถึง Supabase Production ของร้าน โดยตั้งใจ ไม่เคยอ่านค่าใน `.env.local`/`.env.production`) ไฟล์ Migration ที่แนบมาพร้อมให้ท่านนำไปรันเองผ่าน Supabase Dashboard → SQL Editor ตามขั้นตอนใน section "วิธี Deploy" ด้านล่าง

## Fix Log

| วันที่แก้ | จุดที่แก้ | สถานะ |
|---|---|---|
| หลัง Stage 1 approved (รอบตรวจ Security เพิ่มเติม) | **`next_number()` Authorization ภายใน RPC** — เดิมเช็กแค่ `GRANT EXECUTE TO authenticated` (แปลว่า login แล้วเรียกได้ทันที แม้ `profiles.is_active = false` ก็ตาม) แก้ให้เช็ก `auth.uid()`/`profiles.is_active` **ภายในฟังก์ชันเอง** ก่อน consume sequence ทุกครั้ง — รายละเอียดเต็มอยู่หัวข้อ 2 และ 4–5 (Test Group 8 เพิ่มใหม่) | ✅ แก้แล้ว, ทดสอบผ่าน 8/8, Deploy ได้ |

---

## 0. ผลการตรวจสอบก่อนแก้โค้ด/รัน Migration (ตามที่กำชับ 6 ข้อ)

| # | ตรวจอะไร | ผลตรวจ |
|---|---|---|
| 1 | ตรวจ Source Code/Migration ปัจจุบันอีกครั้ง | อ่านสดจากเครื่องจริง: `supabase/schema.sql`, `migration_v2.sql`–`migration_v9.sql`, `seed.sql`, `package.json`, `middleware.ts`, `CLAUDE.md`, `lib/shop.js` — ตรงกับที่บันทึกไว้ใน AS-IS ทุกจุด ไม่มีอะไรเปลี่ยนไปตั้งแต่ตอนวิเคราะห์ AS-IS |
| 2 | ชื่อ Table/Column/Constraint ตรงกับ Spec หรือไม่ | ตรวจครบ 11 ตารางเดิม (`customers, suppliers, materials, stock_in, job_orders, quotations, invoices, receipts, transactions, cost_items, settings`) — **ไม่มีตารางชื่อ `profiles`, `brands`, `document_sequences` อยู่ก่อนแล้ว และไม่มี function ชื่อ `next_number`/`handle_new_auth_user` อยู่ก่อนแล้ว** ไม่ชนชื่อกับของเดิมแน่นอน |
| 3 | Supabase Auth configuration | ไม่พบไฟล์ config ของ Auth ใน repo เลย (ไม่มี `supabase/config.toml`, ไม่มี Edge Function, ไม่มี Auth Hook) — การตั้งค่า Auth (เช่น email confirmation) อยู่ที่ Supabase Dashboard เท่านั้น ไม่ถูก track ใน source control จุดนี้ผมตรวจจาก repo ไม่ได้เพิ่มเติม (ไม่มี credential เข้า Dashboard) — Trigger ที่เขียนไว้ (`on_auth_user_created` บน `auth.users`) ใช้ pattern มาตรฐานของ Supabase ที่ทำงานได้ไม่ว่าจะตั้ง email confirmation แบบไหน เพราะแถวใน `auth.users` ถูก insert ทันทีที่สมัคร ไม่ต้องรอ confirm |
| 4 | Migration เดิมทั้งหมด กัน Schema Drift | ยืนยันจากไฟล์จริง: โปรเจกต์ **ไม่ใช้ Supabase CLI migration system** (ไม่มีโฟลเดอร์ `supabase/migrations/`, ไม่มี `config.toml`, ไม่มี `supabase` ใน devDependencies) — ใช้ไฟล์แบนราบ `migration_v2.sql`…`migration_v9.sql` รันมือผ่าน Dashboard SQL Editor ทีละไฟล์ **→ ผมเปลี่ยนชื่อไฟล์ Migration จากที่ร่างไว้ใน Spec (`001_create_profiles.sql` ฯลฯ แบบ Supabase CLI) มาเป็น `migration_v10.sql`–`migration_v13.sql` ให้ตรงกับ convention จริงของโปรเจกต์แทน** (รายละเอียด deviation นี้อยู่หัวข้อ 8) |
| 5 | ห้าม DROP/RENAME/ทำลายข้อมูลเดิม | Migration ทั้ง 4 ไฟล์เป็น `create table if not exists` / `create or replace function` ล้วน ๆ **ไม่มีคำสั่ง DROP/RENAME/ALTER บนตารางเดิมแม้แต่บรรทัดเดียว** — ตรวจซ้ำด้วย `grep` ยืนยันไม่มีคำว่า `drop table`, `alter table customers/suppliers/materials/stock_in/job_orders/quotations/invoices/receipts/transactions/cost_items/settings` ในไฟล์ทั้งหมด |
| 6 | Backup/Rollback พร้อมก่อน Migration | มี Rollback script คู่กันครบทุกไฟล์ (ทดสอบจริงแล้ว — ดูหัวข้อ 5) — เรื่อง **Backup**: ผมไม่มี credential เข้าถึง Production Database ของร้าน (ตั้งใจไม่แตะ `.env.*`) จึง**ไม่สามารถสั่ง backup ให้อัตโนมัติได้** ก่อนรันจริงบน Production ขอให้ท่านทำตาม Checklist ในหัวข้อ 6 ก่อนกดรันทุกครั้ง |

**สรุป**: ไม่พบ Schema จริงที่ขัดแย้งกับ Spec จุดใดเลย — มีแค่ 1 จุดที่ปรับให้ตรงกับ convention จริงของโปรเจกต์ (ชื่อไฟล์ Migration) ซึ่งไม่กระทบเนื้อหา SQL ที่ Spec กำหนดไว้แต่อย่างใด จึงดำเนินการต่อได้โดยไม่ต้องหยุดรอ

---

## 1. ไฟล์ที่สร้างทั้งหมด (Stage 1)

| ไฟล์ | ปลายทางในโปรเจกต์ | สถานะ |
|---|---|---|
| `migration_v10.sql` | `supabase/migration_v10.sql` | ✅ พร้อมรัน |
| `rollback_v10.sql` | `supabase/rollback_v10.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `migration_v11_seed_owner.TEMPLATE.sql` | `supabase/migration_v11_seed_owner.TEMPLATE.sql` | ⚠️ **ยังรันไม่ได้** — ต้องแทนที่ `<<OWNER_EMAIL_HERE>>` ด้วยอีเมล Login จริงของเจ้าของร้านก่อน (ดูหัวข้อ 7) |
| `rollback_v11.sql` | `supabase/rollback_v11.sql` | ✅ พร้อมใช้ (ต้องแทนอีเมลเช่นกัน) |
| `migration_v12.sql` | `supabase/migration_v12.sql` | ✅ พร้อมรัน — **Rev.2** (เพิ่ม Authorization ภายใน RPC หลังรอบตรวจ Security) |
| `rollback_v12.sql` | `supabase/rollback_v12.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `migration_v13.sql` | `supabase/migration_v13.sql` | ✅ พร้อมรัน (seed ข้อมูล Brand จาก `lib/shop.js` จริง ตรวจแล้วไม่ได้เดา) |
| `rollback_v13.sql` | `supabase/rollback_v13.sql` | ✅ พร้อมใช้ถ้าต้อง rollback |
| `STAGE1-DEPLOYMENT-REPORT.md` (ไฟล์นี้) | `docs/STAGE1-DEPLOYMENT-REPORT.md` | รายงานฉบับเต็ม |

**ไม่มีการแก้ไฟล์แอปพลิเคชันใด ๆ ในเครื่อง** (`app/`, `lib/`, `components/`, `middleware.ts` ฯลฯ) — Stage 1 เป็น Database Foundation ล้วน ๆ ตามที่ระบุ

---

## 2. SQL Migration ที่สร้าง — สรุปแต่ละไฟล์

### `migration_v10.sql` — `profiles`
- สร้างตาราง `profiles` (1 แถวต่อ 1 `auth.users`), `role` เป็น check constraint 6 ค่า, **`is_active` default `false`**
- Trigger `on_auth_user_created` (`security definer`, `search_path` explicit) auto-insert แถว `profiles` ทุกครั้งที่มีคนสมัคร/ถูกสร้างใน `auth.users` — ตั้ง `role='sales', is_active=false` เสมอ (ไม่มีใครถูกยกระดับสิทธิ์อัตโนมัติ)
- RLS: เปิดใช้, มีแค่ policy เดียว — ผู้ใช้อ่านได้เฉพาะแถวตัวเอง ไม่มี policy insert/update/delete ให้ authenticated เลย (เขียนได้ทางเดียวคือผ่าน trigger)

### `migration_v11_seed_owner.TEMPLATE.sql` — Named Owner Seed
- `DO` block ค้นหา `auth.users` ด้วย email ที่ระบุตรง ๆ เท่านั้น ถ้าไม่เจอ → `raise exception` หยุดทันที (ไม่ insert อะไรเงียบ ๆ)
- ถ้าเจอ → upsert `profiles` ของบัญชีนั้นเป็น `role='owner', is_active=true` **เฉพาะบัญชีนั้นแถวเดียว**

### `migration_v12.sql` — `document_sequences` + `next_number()` *(Rev.2 — แก้ตามรอบตรวจ Security)*
- ตาราง `document_sequences` (`doc_type` จำกัดแค่ `JOB/PAY/QT/INV/REC`, `period` บังคับ format 4 หลัก) — เปิด RLS แต่ **ไม่สร้าง policy ใด ๆ เลย** = ปิดกั้นทุกช่องทางเข้าถึงตรง ยกเว้นผ่าน RPC
- ฟังก์ชัน `next_number(doc_type, period, prefix)` — atomic ด้วย `INSERT...ON CONFLICT...DO UPDATE`, `security definer` + `search_path` explicit
- **Permission ชั้นที่ 1 (GRANT)**: `revoke all from public` แล้ว `grant execute` ให้เฉพาะ `authenticated` — `anon` เรียกไม่ได้เด็ดขาด
- **Permission ชั้นที่ 2 (Authorization ภายใน RPC — Rev.2 เพิ่มใหม่)**: ก่อน consume sequence ทุกครั้ง ฟังก์ชันเช็กเอง 3 อย่างตามลำดับ — (1) `auth.uid()` ต้องไม่ null → ไม่งั้น `AUTH_REQUIRED`, (2) ต้องมีแถวใน `profiles` ของ `auth.uid()` → ไม่งั้น `PROFILE_NOT_FOUND`, (3) `profiles.is_active` ต้อง `true` → ไม่งั้น `ACCOUNT_INACTIVE` — ตั้งใจ**ไม่จำกัดเฉพาะ owner/admin** เพราะ role อื่นที่ active (เช่น sales) จะต้องออกเอกสารเองได้ในอนาคต จากนั้นค่อย validate `doc_type` แล้ว insert — เงื่อนไขทั้งหมดอยู่ก่อนบรรทัด `insert` เสมอ จึงรับประกันว่าเรียกไม่ผ่านจะไม่ consume sequence
- หลักการที่ยึดต่อไป: `next_number()` เป็น **internal business primitive** — Business-critical flow (เช่น `confirm_quotation_to_job()` ใน Phase 1B) ควรเป็นคนเรียก `next_number()` เองภายใน transaction ไม่ควรให้ Client เรียก generate running number ตรง ๆ นอกบริบทการสร้างเอกสารจริง

### `migration_v13.sql` — `brands`
- ตาราง `brands` ตาม Spec section 2 เป๊ะ
- RLS: อ่านได้เฉพาะ authenticated ที่ `is_active=true`, เขียนได้เฉพาะ `role in (owner, admin)` เท่านั้น
- Seed 1 แถวจาก `lib/shop.js` ของจริง (`SHOP.name`, `SHOP.address`, `SHOP.taxId`, `SHOP.tel`, `SHOP.bankAccount`, `SHOP.bankName`) — ช่องที่ `shop.js` ไม่มีข้อมูล (`logo_url`, `theme`, ชื่อสถาบันการเงิน) ปล่อย `null` ไว้ ไม่ใส่ค่าสมมติ

---

## 3. ผลกระทบต่อระบบเดิม

**ไม่กระทบเลย** — ยืนยันด้วยการตรวจโค้ดและ schema จริง:
- ไม่มีคำสั่ง ALTER/DROP/RENAME บนตารางเดิมทั้ง 11 ตารางแม้แต่บรรทัดเดียว
- หน้าเว็บทุกหน้าที่มีอยู่ (Invoice/Receipt/Job Order เดิม/Stock/Finance/Cost ฯลฯ) เรียก `lib/db.js` เหมือนเดิมทุกประการ ไม่มีจุดไหนถูกแก้
- `middleware.ts` **ไม่ถูกแตะในรอบนี้** (ยังเป็น no-op เหมือนเดิม) — ผู้ใช้ทุกคน login เข้าใช้งานได้ตามปกติ ยังไม่มี Auth Guard บังคับ (ดูหมายเหตุสำคัญหัวข้อ 7)
- ตารางใหม่ 3 ตาราง (`profiles`, `document_sequences`, `brands`) ไม่มีความสัมพันธ์ (FK) จากตารางเดิมมาหาเลย จึงลบทิ้งได้อย่างปลอดภัย 100% ถ้าต้อง rollback
- ผลข้างเคียงเดียวที่ผู้ใช้จะสังเกตเห็น (หลังรัน v10): มีตาราง `profiles` เกิดขึ้นให้ทุกบัญชีที่มีอยู่ (role=sales, is_active=false ทั้งหมด) — **แต่เนื่องจากยังไม่มี Auth Guard และยังไม่มีอะไรในแอปตรวจ `is_active`เลยในรอบนี้ ผู้ใช้เดิมจึงยังทำงานได้ปกติทุกอย่างเหมือนเดิม 100% ไม่มีใครถูกบล็อก** (การบล็อกจริงจะเริ่มเมื่อ Stage ถัดไปเพิ่ม Auth Guard/RLS Cutover ของ job_orders)

---

## 4–5. Test ที่รัน และ ผลการรัน

**วิธีทดสอบ**: เนื่องจากผมไม่มี credential เข้าถึง Supabase Production ของร้าน (ตั้งใจไม่แตะ `.env.local`/`.env.production` เพื่อความปลอดภัย) จึง **จำลอง Postgres 16 ในสภาพแวดล้อมของผมเอง** สร้าง mock `auth.users` + `auth.uid()` + roles `anon`/`authenticated` ให้พฤติกรรมตรงกับ Supabase จริง แล้ว **รันไฟล์ Migration ทั้ง 4 ไฟล์ตัวจริงเป๊ะ ๆ** (ไฟล์เดียวกับที่แนบให้ท่าน ไม่ใช่คนละชุด) ก่อนยิง Test — ผลลัพธ์นี้คือพฤติกรรมจริงของ SQL ที่เขียน ไม่ใช่การเดา

| Test Group | จำนวน Test | ผ่าน | ไม่ผ่าน |
|---|---|---|---|
| 1. profiles auto-create trigger | 2 | 2 | 0 |
| 2. profiles RLS (self-read only) | 4 | 4 | 0 |
| 3. document_sequences ปิดกั้นการเข้าตรง | 2 | 2 | 0 |
| 4. next_number() permission + ความถูกต้อง | 5 | 5 | 0 |
| 5. next_number() concurrency (20 caller พร้อมกัน) | 2 | 2 | 0 |
| 6. brands RLS + ความถูกต้องของ Seed data | 6 | 6 | 0 |
| 7. Named Owner Seed (v11) — ทดสอบด้วยอีเมลสมมติ | 8 | 8 | 0 |
| 8. *(Rev.2 เพิ่มใหม่)* `next_number()` Authorization ภายใน RPC | 4 | 4 | 0 |
| 9. *(Rev.2 เพิ่มใหม่)* เรียกไม่ผ่านต้องไม่ consume sequence | 2 | 2 | 0 |
| 10. *(Rev.2 เพิ่มใหม่)* Concurrency ยังไม่ชนหลังเพิ่ม auth check | 2 | 2 | 0 |
| **รวม (รวม Rev.2 fix)** | **37** | **37** | **0** |

### รายละเอียด Test Group 8–10 (Rev.2 — fix `next_number()` Security)

| Test | ผล |
|---|---|
| `anon` เรียก `next_number()` ตรง → ปฏิเสธ (GRANT-level, เหมือนเดิม) | ✅ PASS |
| `authenticated` + `profiles.is_active=false` เรียกตรง → ปฏิเสธด้วย `ACCOUNT_INACTIVE` (**นี่คือจุดที่แก้**) | ✅ PASS |
| `authenticated` + `profiles.is_active=true` เรียก → สำเร็จ ได้เลขจริง | ✅ PASS |
| `authenticated` ที่ไม่มีแถว `profiles` เลย (edge case) → ปฏิเสธด้วย `PROFILE_NOT_FOUND` | ✅ PASS |
| ยิง 3 การเรียกที่ไม่ผ่าน (anon / inactive user / doc_type ผิด) ติดกัน แล้วเช็กว่าเลขถัดไปยังต่อเนื่องไม่มีช่องว่าง (`PAY-4001-0001` → เรียกไม่ผ่าน 3 ครั้ง → เรียกผ่านได้ `PAY-4001-0002` ไม่ใช่ `-0005`) | ✅ PASS — พิสูจน์ว่าเรียกไม่ผ่าน**ไม่ consume sequence จริง** |
| ยิง 20 caller พร้อมกันจริง (ทั้งหมด active/authorized) หลังเพิ่ม auth check เข้าไปในฟังก์ชัน → ยังได้ 20 เลขไม่ซ้ำกันเหมือนเดิม | ✅ PASS — auth check ไม่ทำให้เกิด race condition ใหม่ |

รายละเอียดที่ทดสอบจริง (ที่สำคัญ):
- สมัครสมาชิกใหม่ → ได้ `profiles` แถวใหม่ `role=sales, is_active=false` อัตโนมัติ ✅
- User A อ่านโปรไฟล์ตัวเองได้ แต่อ่านของ User B ไม่ได้ / เขียนตรงไม่ได้เลย ✅
- `anon` role เข้าถึง `profiles`/`document_sequences`/`brands` ไม่ได้ (RLS บล็อกหมด) ✅
- `anon` เรียก `next_number()` โดยตรง → **permission denied** (EXECUTE ถูก revoke จริง) ✅
- ยิง `next_number('JOB','2609','JOB')` **20 ครั้งพร้อมกันจริง (concurrent process)** → ได้เลข 20 ใบไม่ซ้ำกันเลยสักใบ (`JOB-2609-0001` … `-0020` เรียงไม่ชนกัน) — พิสูจน์ว่ากัน Race Condition ได้จริง ไม่ใช่แค่ในทฤษฎี ✅
- เปลี่ยน period (`2609`→`2610`) → เลขเริ่มนับใหม่จาก `0001` ✅
- `sales` role พยายาม insert `brands` → ถูกบล็อก, เปลี่ยนเป็น `owner` แล้วลองใหม่ → insert ได้ ✅
- รัน `migration_v11` (แทนอีเมลสมมติ) → ตั้งเฉพาะบัญชีที่ระบุเป็น Owner, บัญชีอื่นที่มีอยู่ก่อน **ไม่ถูก auto-elevate** (ยังเป็น sales/inactive เหมือนเดิม) ✅
- รัน `migration_v11` ด้วยอีเมลที่ไม่มีในระบบ → **ล้มเหลวทันทีพร้อมข้อความชัดเจน** ไม่ insert อะไรเงียบ ๆ ✅

Log เต็มของการรันทดสอบ แนบเป็นไฟล์ `test_output.log` ให้ตรวจสอบได้

---

## 6. Rollback — วิธีคืนกลับ (ทดสอบจริงแล้ว)

รันย้อนลำดับ `rollback_v13.sql` → `rollback_v12.sql` → `rollback_v10.sql` (และ `rollback_v11.sql` ถ้าเคยรัน v11 ไปแล้วและต้องการถอด Owner ออกโดยไม่ลบตาราง) — **ทดสอบจริงแล้วว่ารันสำเร็จไม่มี error และลบทุกอย่างที่ Stage 1 เพิ่มออกจนหมด ไม่เหลือค้าง** (ตรวจด้วย `\dt` และ query `pg_proc` หลัง rollback ครบ → ว่างเปล่าตามคาด) — ทดสอบซ้ำอีกรอบหลังแก้ `migration_v12.sql` เป็น Rev.2 แล้วเช่นกัน ผลเหมือนเดิม (`rollback_v12.sql` ไม่ต้องแก้ เพราะยัง `drop function`/`drop table` ตัวเดิม signature เดิม)

**ก่อนรันจริงบน Production ขอให้ทำตาม Checklist นี้เสมอ** (ผมให้ไม่ได้เพราะไม่มี credential):
1. Supabase Dashboard → Database → Backups → กด Backup ด้วยมือ (หรือถ้ามี point-in-time recovery เปิดอยู่ ยิ่งดี) ก่อนรัน `migration_v10.sql` เป็นไฟล์แรก
2. รันทีละไฟล์ ไม่รันรวดเดียวหลายไฟล์พร้อมกัน (ตามที่กำชับ) — ตรวจผลทุกครั้งก่อนไปไฟล์ถัดไป
3. ถ้าเกิดปัญหาไม่คาดคิดระหว่างทาง ให้หยุดแล้วรัน rollback ของไฟล์ล่าสุดที่รันไปก่อน ไม่ต้อง rollback ทั้งหมดถ้าไฟล์ก่อนหน้าไม่มีปัญหา

---

## 7. สิ่งที่ยังไม่ได้ทำ (ตามขอบเขต Stage 1)

ตรงตาม "ยังไม่ทำ" ที่ระบุไว้ทุกข้อ:
- ❌ ALTER `job_orders`
- ❌ `job_order_items` / `job_order_variants`
- ❌ RPC `confirm_quotation_to_job()`
- ❌ Job Order V2 UI
- ❌ RLS Cutover ของ Phase 1B (นโยบาย RLS เดิมของ `job_orders`/`quotations`/ฯลฯ ยังเป็น `using(true)` แบบเดิม 100% — ยังไม่แตะ)

**สิ่งที่ต้องแจ้งให้ทราบเพิ่มเติม (ไม่ได้อยู่ในรายการ "ยังไม่ทำ" ที่ระบุไว้ชัด แต่ควรทราบก่อนไป Stage 2):**

1. ⚠️ **`middleware.ts` (Auth Guard) — ผมยังไม่แตะในรอบนี้** เพราะรายการ "Implement เฉพาะ Foundation" ที่ระบุมามี 5 อย่าง (`profiles`/Named Owner Seed/`document_sequences`/`next_number()`/`brands`) ไม่ได้เอ่ยถึง Auth Guard ตรง ๆ แม้ Implementation Spec เดิมจะเคยผูก Auth Guard ไว้กับ Phase 1A ก็ตาม — ผมเลือกตีความแคบตามรายการที่ระบุมาเป๊ะ ๆ เพื่อไม่ขยายขอบเขตเอง **ถ้าต้องการให้เปิด Auth Guard จริงด้วยใน Stage นี้ แจ้งได้เลย ผมเตรียมพร้อมทำต่อทันที**
2. ⚠️ **`migration_v11` ยังรันไม่ได้จนกว่าจะได้อีเมล Login จริงของเจ้าของร้าน** (ตัวที่ใช้ Login เข้า Supabase Auth ของระบบ CSCREEN ไม่ใช่อีเมลอื่น) — ผมไม่เดาเองเด็ดขาดตามที่กำชับ กรุณาแจ้งอีเมลนั้นมา แล้วผมจะกรอกใน template ให้พร้อมรัน (หรือท่านแก้ในไฟล์เองก็ได้ก่อนรัน)
3. ยังไม่ได้รัน Migration ใด ๆ กับ Production DB จริง — รอท่านตรวจไฟล์ + ทำ Backup ตาม Checklist ก่อน แล้วรันเองผ่าน Supabase Dashboard (หรือแจ้งให้ผมช่วยได้ถ้าท่านต้องการมอบสิทธิ์เข้าถึงชั่วคราว)

---

## 8. Deviation จาก Spec ที่ปรับให้ตรงกับความจริง (ตามที่ต้องรายงาน)

**จุดเดียว**: ชื่อไฟล์ Migration — Spec section 4 (Folder Structure) เคยยกตัวอย่างไฟล์แบบ Supabase CLI (`20260915000001_profiles.sql` ฯลฯ ในโฟลเดอร์ `supabase/migrations/`) แต่ตรวจแล้วโปรเจกต์จริง **ไม่ได้ใช้ Supabase CLI** (ไม่มี `config.toml`, ไม่มี CLI ใน `package.json`) ใช้ไฟล์แบนราบ `migration_v2.sql`…`migration_v9.sql` ใน `supabase/` แทน — ผมจึงตั้งชื่อไฟล์ Stage 1 เป็น **`migration_v10.sql`–`migration_v13.sql`** ต่อจากของเดิมให้ตรงกับ convention จริง **เนื้อหา SQL/Schema/RLS/RPC ทุกอย่างตรงตาม Spec ทุกประการ ไม่มีจุดไหนต่างจาก Spec ด้าน Data/Logic เลย** เป็นแค่เรื่องตำแหน่ง/ชื่อไฟล์เท่านั้น จึงไม่ใช่กรณี "Schema ไม่ตรงกับ Spec" ที่ต้องหยุดรอ — ดำเนินการต่อและรายงานให้ทราบตามนี้
