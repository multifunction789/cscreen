# CSCREEN ERP V2 — Stage 4 Report: Backfill + Legacy Status Compatibility

> ขอบเขต: เฉพาะ Stage 4 ตาม Implementation Spec Rev.2 (FROZEN) section 8 — Backfill สถานะเดิม (`migration_v21.sql`) + เปิด Compatibility Trigger (`migration_v22.sql`) **เท่านั้น**
> **ยังไม่มีการรัน Migration ใด ๆ กับ Production Database จริง** — เช่นเดียวกับ Stage 1–3 ทุกอย่างในรายงานนี้ทดสอบกับ Postgres จำลองในสภาพแวดล้อมของผม (ไม่มี credential เข้าถึง Supabase Production ของร้าน โดยตั้งใจ) ไฟล์ Migration แนบมาให้ท่านรันเองผ่าน Supabase Dashboard → SQL Editor
> **ตีความคำสั่ง "ลุย"**: ดำเนินการต่อจาก Stage 3 (RPC พร้อมแล้ว) เข้าสู่ Stage 4 ตาม Section 8 — งาน coding ที่ผมทำได้เองโดยไม่ต้องรอคำตอบจากท่าน ยังไม่แตะ RLS Cutover/Job Order V2 UI (สงวนไว้ Stage 5-6) — 2 จุดเปิดค้างเดิม (อีเมล Owner, `middleware.ts`) ยังไม่ถูกแตะเช่นเดิม
> **มีจุดที่ต้องแจ้งก่อนตัดสินใจ 1 จุดใหม่** — ดูหัวข้อ 0 และ 8 (เรื่อง `payment_status`)

---

## 0. ผลการตรวจสอบก่อนแก้โค้ด/รัน Migration

| # | ตรวจอะไร | ผลตรวจ |
|---|---|---|
| 1 | ตรวจ Source/Schema ปัจจุบันอีกครั้งก่อนเริ่ม | เทียบ Spec 1B-8/1B-9 (`012_backfill_job_orders_status.sql`, `013_create_status_compat_trigger.sql`) + Mapping ตารางใน `CSCREEN-TOBE-V2-ARCHITECTURE.md` section 19 กับ Schema จริงหลัง Stage 1-3 — ครบทุกคอลัมน์/ตารางที่ต้องใช้ |
| 2 | ชื่อ Function/Trigger ชนของเดิมหรือไม่ | ไม่มี `sync_legacy_status_to_v2` อยู่ก่อนแล้วในระบบจริง |
| 3 | Auth config | ไม่เกี่ยวข้องเพิ่มเติม |
| 4 | Migration เดิมทั้งหมด กัน Drift | `migration_v21.sql`/`v22.sql` ต่อท้าย `migration_v20.sql` (Stage 3) พอดี |
| 5 | ห้าม DROP/RENAME/ทำลายข้อมูลเดิม | `v21` เป็น `UPDATE` เฉพาะ 3 คอลัมน์ใหม่ (`job_status/artwork_status/production_status`) เท่านั้น **ไม่แตะคอลัมน์ `status` เดิมแม้แต่บรรทัดเดียว** (ตรวจแล้ว, ทดสอบยืนยันด้วย Test Group A) — `v22` เป็น `create or replace function` + `create trigger` ล้วน ๆ ไม่มี DDL แตะตาราง |
| 6 | Backup/Rollback พร้อม | Rollback ทดสอบจริงแล้ว (หัวข้อ 6) — Backup ผมสั่งเองไม่ได้เหมือนเดิม |

**⚠️ ประเด็นที่ต้องแจ้งก่อนดำเนินการต่อ (ไม่ใช่ Schema ขัดแย้ง แต่เป็นขอบเขตที่ควรทราบ — ไม่ใช่การตัดสินใจเดาเอง)**:

ตาราง Mapping ใน Architecture section 19 ระบุว่า **Payment Status** ต้อง "คำนวณจากข้อมูล `deposit`/`receipts` เดิม แปลงเป็น `payments` record ... แล้วคำนวณจากผลรวมเทียบ `sales_total`" — แต่ตาราง `payments` เป็นขอบเขตของ **Phase 1D** (ระบุชัดใน Implementation Spec Rev.2 หัวข้อ "ขอบเขต" ว่า `payments`/`receipts`/Outstanding อยู่ Phase 1D ไม่ใช่ 1A/1B) ไม่มีอยู่ใน Final Table Schema section 2 ของ Spec ฉบับที่ FROZEN แล้วเลย

ผมตรวจสอบต่อว่า **Compatibility Trigger ที่ Spec ออกแบบไว้เอง (section 2, Rev.2)** ก็ไม่ได้ sync `payment_status` เช่นกัน — sync แค่ `job_status`/`artwork_status`/`production_status` 3 คอลัมน์เท่านั้น → **สอดคล้องกันทั้ง Backfill และ Trigger ว่า `payment_status` ตั้งใจอยู่นอกขอบเขต Phase 1B จริง ไม่ใช่ความขัดแย้งที่ต้องหยุดรอ** — ดังนั้น `migration_v21.sql` **ไม่แตะ `payment_status`** ปล่อยไว้ที่ค่า default `'Unpaid'` ที่ `migration_v14.sql` ตั้งไว้ให้ทุกแถวตั้งแต่ Stage 2 จนกว่า Phase 1D จะสร้างตาราง `payments` และมี migration คำนวณค่าจริงตามสูตรใน Architecture — รายละเอียดเต็มอยู่หัวข้อ 8

**สรุป**: ดำเนินการต่อได้โดยไม่ต้องหยุดรอคำตอบ เพราะจุดนี้มีหลักฐานยืนยันจาก Spec เองสองจุด (ขอบเขต Phase + Trigger design) ว่าสอดคล้องกัน แต่แจ้งให้ทราบไว้ชัดเจนเผื่อท่านต้องการปรับแผน Phase 1D

---

## 1. ไฟล์ที่สร้างทั้งหมด (Stage 4)

| ไฟล์ | ปลายทางในโปรเจกต์ | สถานะ |
|---|---|---|
| `migration_v21.sql` | `supabase/migration_v21.sql` | ✅ พร้อมรัน — Backfill 4-status จาก `status` เดิม |
| `rollback_v21.sql` | `supabase/rollback_v21.sql` | ✅ พร้อมใช้ **เฉพาะก่อน Stage 6** (ดูคำเตือนในไฟล์) |
| `migration_v22.sql` | `supabase/migration_v22.sql` | ✅ พร้อมรัน — Compatibility Trigger |
| `rollback_v22.sql` | `supabase/rollback_v22.sql` | ✅ พร้อมใช้ — ไฟล์เดียวกับที่ Stage 7 Post-Cutover จะใช้จริง |
| `STAGE4-DEPLOYMENT-REPORT.md` (ไฟล์นี้) | `docs/STAGE4-DEPLOYMENT-REPORT.md` | รายงานฉบับเต็ม |

**ต้องรัน `migration_v21.sql` ก่อน `migration_v22.sql` เสมอ** (ลำดับสำคัญ — Backfill ต้องเสร็จก่อนเปิด Trigger เพื่อไม่ให้แถวเดิมมีค่าตั้งต้นผิด) และต้องรัน Stage 1-3 (`v10`–`v20`) ให้เสร็จก่อนทั้งคู่

**ไม่มีการแก้ไฟล์แอปพลิเคชันใด ๆ ในเครื่อง**

---

## 2. SQL Migration ที่สร้าง — สรุป

### `migration_v21.sql` — Backfill `job_orders` 4-status
`UPDATE` แถวเดิมทุกแถว (`where status is not null`) ตาม Mapping ตารางเดียวกับ Architecture section 19 เป๊ะ (7 ค่า `status` เดิม → `job_status`/`artwork_status`/`production_status`) — ค่า `status` ที่ผิดปกติไม่ตรง 7 ค่ามาตรฐาน (data เพี้ยน) จะ**ไม่ถูกเดา** คงค่าที่มีอยู่เดิมไว้ (ไม่ overwrite มั่ว) — `payment_status` ไม่ถูกแตะ (ดูหัวข้อ 0)

### `migration_v22.sql` — Compatibility Trigger `sync_legacy_status_to_v2()`
`BEFORE UPDATE OF status ON job_orders` — ทุกครั้งที่หน้า Job Order เดิมแก้ `status` จริง (ค่าใหม่ต่างจากเดิม) จะ auto-map ไปอัปเดต 3 คอลัมน์ใหม่ให้ตรงกันทันที ด้วย Mapping ตัวเดียวกับ `migration_v21.sql` เป๊ะ พร้อมบันทึก `job_status_history` อัตโนมัติทุกครั้ง — ทิศทางเดียว (Legacy→V2 เท่านั้น, ไม่ trigger เมื่อแก้คอลัมน์ V2 ฝั่งเดียว) — `security definer`, `search_path` explicit, `revoke all from public` (ไม่ grant execute ให้ใครเลยเพราะเรียกผ่าน Trigger เท่านั้น ไม่มีใครควรเรียกตรง)

---

## 3. ผลกระทบต่อระบบเดิม

**ไม่กระทบการทำงานของหน้าเว็บเดิมเลย**:
- หน้า Job Order เดิมยังแก้ `status` (คอลัมน์เดิม) ได้ปกติทุกประการ ไม่มี error ใหม่ ไม่มีขั้นตอนเพิ่มที่ผู้ใช้ต้องทำ — Trigger ทำงานเบื้องหลังเงียบ ๆ
- `migration_v21.sql` แตะแค่คอลัมน์ใหม่ 3 คอลัมน์ที่ยังไม่มี UI ไหนอ่าน (Job Order V2 UI ยังไม่สร้างจนกว่าจะถึง Stage 6) — ทดสอบยืนยันว่า `status` เดิมไม่ถูกแตะเลย
- ผลข้างเคียงเดียวที่เกิดขึ้นจริงตอนนี้: ทุกครั้งที่มีการแก้ `status` เดิม จะมี insert เข้า `job_status_history` เพิ่ม 1 แถว — ตารางนี้ไม่มีใครอ่านอยู่ในรอบนี้เช่นกัน (Stage 6 ถึงจะมี UI แสดง)

---

## 4–5. Test ที่รัน และ ผลการรัน

**วิธีทดสอบ**: เหมือน Stage 1-3 — จำลอง schema เต็ม (`migration_v10→v22` ตัวจริงเป๊ะ) บน Postgres local พร้อมข้อมูล legacy จำลอง (`JO-1001` status `กำลังสกรีน`, `JO-1002` status `ส่งงานแล้ว`) แล้วเพิ่มแถวทดสอบครอบคลุมค่า `status` ที่เหลืออีก 5 ค่า เพื่อยืนยัน Mapping ครบทั้ง 7 ค่าจริง ไม่ใช่แค่ 2 ค่าที่มีอยู่ในข้อมูลตัวอย่าง

| Test Group | ครอบคลุม | จำนวน | ผ่าน | ไม่ผ่าน |
|---|---|---|---|---|
| A. Backfill Correctness (ครบ Mapping 7 ค่า) | migration_v21 | 13 | 13 | 0 |
| B. Compatibility Trigger sync ถูกต้อง | Test #20 | 4 | 4 | 0 |
| C. Sync ทิศทางเดียว (V2→Legacy ไม่ sync กลับ) | Test #21 | 2 | 2 | 0 |
| D. Post-Cutover Cleanup หยุด sync จริง | Test #22 | 2 | 2 | 0 |
| **รวม** | **Test #20–22 ครบ + Backfill เต็ม 7 ค่า** | **21** | **21** | **0** |

### รายละเอียดที่สำคัญ

- Backfill ทั้ง 7 ค่า `status` เดิม → 4-status ใหม่ตรงตาม Mapping ทุกค่า (`รอมัดจำ`→Active/Not Started/Waiting, ..., `ส่งงานแล้ว`→Completed/Approved/Delivered) ✅
- `payment_status` ยังคงเป็น `Unpaid` (ค่า default เดิม) ไม่ถูกแตะ ตามที่แจ้งไว้หัวข้อ 0 ✅
- **Test #20**: แก้ `status` จากหน้า Legacy (`รอออกแบบ`→`กำลังสกรีน`) แล้วเปิดดู 4-status ใหม่ทันที → `production_status`/`artwork_status` ตรงกับ Mapping ของค่าใหม่ (`In Production`/`Approved`) ไม่ใช่ค่าเก่าที่ backfill ไว้ตอนแรก + มี `job_status_history` บันทึกอัตโนมัติ ✅
- **Test #21**: แก้ 4-status โดยตรง (จำลองการแก้จากหน้า V2 ในอนาคต) → คอลัมน์ `status` เดิมไม่ถูก sync กลับเลย (ทิศทางเดียวจริง) และไม่มี legacy-sync history record ใหม่เกิดขึ้น (Trigger ไม่ trigger ตัวเอง) ✅
- **Test #22**: หลังรัน `rollback_v22.sql` (จำลอง Post-Cutover) → แก้ `status` เดิมอีกครั้ง → `production_status` **ไม่เปลี่ยนตามอีกต่อไป** และยืนยันว่า Trigger object หายไปจริงจาก `pg_trigger` ✅ — พิสูจน์ cleanup สมบูรณ์

Log เต็มของการรันทดสอบ แนบเป็นไฟล์ `stage4_test_output.log` ให้ตรวจสอบได้

---

## 6. Rollback — วิธีคืนกลับ (ทดสอบจริงแล้ว)

รันย้อนลำดับ `rollback_v22.sql` ก่อน (DROP Trigger กัน trigger ยิงระหว่าง rollback v21) แล้วค่อย `rollback_v21.sql` — **ทดสอบจริงแล้วว่าสำเร็จไม่มี error ทั้งคู่**, `pg_trigger`/`pg_proc` หลัง rollback v22 → 0 แถวตามคาด, และ `job_orders` หลัง rollback v21 → 3 คอลัมน์ใหม่กลับเป็นค่า default ของ Stage 2 (`Active`/`Not Started`/`Waiting`) ทุกแถวตามคาด โดย `status` เดิมยังคงค่าดั้งเดิมไม่เปลี่ยนตลอดทั้งกระบวนการ

**⚠️ ข้อควรระวังสำคัญเรื่อง `rollback_v21.sql`**: ใช้ได้อย่างปลอดภัย**เฉพาะช่วงก่อน Stage 6 (Job Order V2 UI) เปิดใช้งานจริงเท่านั้น** เพราะถ้ามีผู้ใช้แก้ 4-status ผ่านหน้า V2 ไปแล้ว rollback นี้จะเขียนทับค่าจริงของผู้ใช้ทิ้งด้วย (คำเตือนนี้เขียนไว้ในไฟล์ rollback เองด้วย)

**ก่อนรันจริงบน Production ขอให้ทำตาม Checklist นี้เสมอ**:
1. Backup ด้วยมือก่อนรัน `migration_v21.sql`
2. รัน `v21` ก่อน `v22` เสมอ (ลำดับสำคัญ)
3. หลังรัน `v22` แล้ว ทดสอบแก้ `status` จาก Job Order เดิม 1 ใบจริง ๆ บน Production แล้วเช็ก 4-status ใหม่ผ่าน SQL Editor ว่า sync ถูกต้องก่อนถือว่าเสร็จสมบูรณ์

---

## 7. สิ่งที่ยังไม่ได้ทำ (ตามขอบเขต Stage 4)

- ❌ RLS Cutover ของ `job_orders`/`quotations` (Stage 5)
- ❌ Server Action/UI ที่เรียกใช้ `confirm_quotation_to_job()` จริง (Stage 6)
- ❌ Job Order V2 UI (Stage 6)
- ❌ DROP Compatibility Trigger แบบถาวร (สงวนไว้ Stage 7 Post-Cutover จริง — ที่ทดสอบในรอบนี้เป็นแค่การพิสูจน์ว่า rollback ทำงานถูกต้อง ไม่ใช่การ Cutover จริง)

**2 จุดที่ยังเปิดค้างจาก Stage 1-3 (ยังไม่ได้รับคำตอบ)**: `middleware.ts`/Auth Guard, อีเมล Owner จริงสำหรับ `migration_v11`

**1 จุดใหม่ที่แจ้งไว้ (ไม่ใช่ Blocker แต่ควรทราบ)**: `payment_status` จะยังคงเป็น `Unpaid` สำหรับ Job เดิมทุกใบจนกว่า Phase 1D จะสร้างตาราง `payments` และมี migration คำนวณค่าจริง

---

## 8. Deviation/Judgment Call จาก Spec ที่ต้องรายงาน

**จุดเดียว** (อธิบายละเอียดในหัวข้อ 0): พบว่าตาราง Mapping ใน Architecture section 19 อ้างถึงการคำนวณ `payment_status` จากตาราง `payments` ที่ยังไม่ถูกสร้าง (Phase 1D) — ตรวจสอบไขว้กับ Compatibility Trigger design ของ Spec เองแล้วพบว่าสอดคล้องกัน (Trigger ก็ไม่ sync `payment_status` เช่นกัน) จึงสรุปว่านี่คือขอบเขตที่ตั้งใจแยกไว้ ไม่ใช่ความขัดแย้งของ Schema — **ไม่ได้ตัดสินใจเดาสูตรคำนวณเอง** เพียงปล่อย `payment_status` ไว้ที่ค่า default ที่มีอยู่แล้วจนกว่า Phase 1D จะมาถึง ไม่มีจุดอื่นที่เบี่ยงจาก Spec เลย
