# CSCREEN ERP V2 — Stage 5 Report: RLS Cutover (role-based policies)

> ขอบเขต: เฉพาะ Stage 5 ตาม Implementation Spec Rev.2 (FROZEN) section 8 — เปลี่ยน RLS policy ของ `job_orders`, `job_order_items`, `job_order_variants`, `job_status_history`, `job_files`, `brands`, `profiles` จาก `using(true)` → policy อิง `profiles.role`/`is_active` **เท่านั้น** (`quotations` ไม่อยู่ในรายการนี้ ไม่ถูกแตะ — ดูเหตุผลหัวข้อ 2)
> **ยังไม่มีการรัน Migration ใด ๆ กับ Production Database จริง**
> **ตีความคำสั่ง "ลุย"**: ดำเนินการต่อจาก Stage 4 เข้าสู่ Stage 5 ตาม Section 8 — งาน coding/ทดสอบที่ผมทำได้เองในสภาพแวดล้อมจำลอง

---

# ⚠️⚠️⚠️ คำเตือนก่อนอ่านต่อ — อ่านหัวข้อนี้ก่อนทำอะไรกับไฟล์นี้ ⚠️⚠️⚠️

**Spec ต้นฉบับเรียก Stage นี้ว่า "จุดเสี่ยงที่สุด" ของทั้งแผน 7 Stage เอง (section 6 ขั้นที่ 6)** และตอนนี้มีเงื่อนไขจริงที่ทำให้ความเสี่ยงนั้นยังไม่คลี่คลาย:

**ห้ามรัน `migration_v23.sql` บน Production จนกว่าจะยืนยันครบ 2 ข้อนี้ก่อนเสมอ**:
1. รัน `migration_v11_seed_owner.TEMPLATE.sql` (กรอกอีเมลจริงของเจ้าของร้านแล้ว) สำเร็จแล้ว — **ยังไม่ได้รับอีเมลนี้จากท่านเลยจนถึงตอนนี้** (เปิดค้างมาตั้งแต่ Stage 1)
2. ยืนยันแล้วว่า Owner คนนั้น login เข้าระบบได้จริง และ `profiles.is_active = true` จริง

**ถ้ารัน `migration_v23.sql` ก่อนมี Owner ที่ active อยู่จริงบน Production**: `job_orders`, `job_order_items`, `job_order_variants`, `job_status_history`, `job_files` และการอัปเดต `profiles` **จะล็อกทุกคนออกพร้อมกันทันที** เพราะ policy ใหม่ทุกอันเช็ก `profiles.is_active = true` — ถ้าไม่มีใคร active เลยในตอนนั้น (ซึ่งคือสถานะปัจจุบันของระบบจริง เพราะ `migration_v11` ยังรันไม่ได้) **จะไม่มีใครเข้าถึงข้อมูล Job Order ผ่านหน้าเว็บได้เลยแม้แต่คนเดียว** จนกว่าจะแก้ไขด้วยมือผ่าน SQL Editor โดยตรง

**คำแนะนำ**: เก็บไฟล์นี้ไว้ก่อน ยังไม่ต้องรันจนกว่าจะแจ้งอีเมล Owner มาและรัน `migration_v11` สำเร็จแล้ว — ผมทดสอบและเตรียมไฟล์ให้พร้อมเพื่อไม่ให้ Stage 5 เป็นคอขวดตอนที่ท่านพร้อม แต่**การรันจริงควรรอจนกว่าจะปลดล็อกเงื่อนไขนี้**

---

## 0. ผลการตรวจสอบก่อนแก้โค้ด/รัน Migration

| # | ตรวจอะไร | ผลตรวจ |
|---|---|---|
| 1 | ตรวจ Source/Schema ปัจจุบันอีกครั้งก่อนเริ่ม | เทียบ Spec section 1 แถว 46 (1B-10) + section 2 "RLS Policy ตัวอย่างรูปแบบ" กับ Schema จริงหลัง Stage 1-4 — ครบทุกตาราง |
| 2 | Policy ชื่อชนของเดิมหรือไม่ | ตรวจ `pg_policies` จำลองแล้ว ไม่ชนชื่อใด ๆ |
| 3 | Auth config | ไม่เกี่ยวข้องเพิ่มเติม |
| 4 | Migration เดิมทั้งหมด กัน Drift | `migration_v23.sql` ต่อท้าย `migration_v22.sql` (Stage 4) พอดี |
| 5 | ห้าม DROP/RENAME/ทำลายข้อมูลเดิม | ไฟล์นี้เป็น `drop policy` + `create policy` + `create function` ล้วน ๆ **ไม่มี DDL แตะข้อมูลหรือคอลัมน์ใด ๆ เลย** — เป็นการเปลี่ยนกฎการเข้าถึง ไม่ใช่การเปลี่ยนข้อมูล |
| 6 | Backup/Rollback พร้อม | Rollback ทดสอบจริงแล้ว (หัวข้อ 6) — **แต่ backup ไม่ช่วยอะไรกับความเสี่ยงหลักของ Stage นี้** (ความเสี่ยงคือ "ล็อกทุกคนออก" ไม่ใช่ "ข้อมูลหาย") วิธีแก้ตัวจริงคือ Checklist ด้านบนสุดของรายงานนี้ |

**สรุป**: ไม่พบ Schema ขัดแย้งกับ Spec — แต่พบ **บั๊กจริงในการออกแบบของผมเอง** ระหว่างทดสอบ (ไม่ใช่ปัญหาจาก Spec) ซึ่งแก้แล้วและรายงานไว้ในหัวข้อ 8

---

## 1. ไฟล์ที่สร้างทั้งหมด (Stage 5)

| ไฟล์ | ปลายทางในโปรเจกต์ | สถานะ |
|---|---|---|
| `migration_v23.sql` | `supabase/migration_v23.sql` | ✅ ทดสอบผ่านครบ — **แต่ยังไม่ควรรันบน Production จนกว่าจะปลดล็อกเงื่อนไขด้านบน** |
| `rollback_v23.sql` | `supabase/rollback_v23.sql` | ✅ พร้อมใช้ทันทีถ้าจำเป็น (ทดสอบแล้วคืนกลับสมบูรณ์) |
| `STAGE5-DEPLOYMENT-REPORT.md` (ไฟล์นี้) | `docs/STAGE5-DEPLOYMENT-REPORT.md` | รายงานฉบับเต็ม |

**ต้องรัน Stage 1-4 (`v10`–`v22`) ให้เสร็จก่อนเสมอ** และ**ต้องรัน `migration_v11` (Owner จริง) ให้สำเร็จก่อน** ด้วย (ข้อกำหนดใหม่ที่ Stage นี้เพิ่มเข้ามา — ไม่ใช่แค่ทางเทคนิคที่ทำได้ แต่จำเป็นเพื่อไม่ให้ล็อกทุกคนออก)

---

## 2. SQL Migration ที่สร้าง — สรุป

### `migration_v23.sql` — RLS Cutover

เปลี่ยน policy ของ 6 ตารางจากเดิม (`using(true)` หรือไม่มี policy เลย) เป็น role-based ตาม Spec section 2 เป๊ะ:

| ตาราง | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `job_orders` | active ใดก็ได้ | owner/admin/sales | owner/admin/sales/designer/production | ไม่เปิด (ไม่มี feature ลบ) |
| `job_order_items` | active ใดก็ได้ | owner/admin/sales | owner/admin/sales/designer/production | ไม่เปิด |
| `job_order_variants` | active ใดก็ได้ | owner/admin/sales | owner/admin/sales/designer/production | ไม่เปิด |
| `job_status_history` | active ใดก็ได้ | ไม่เปิด (เขียนผ่าน RPC/Trigger เท่านั้น) | ไม่เปิด | ไม่เปิด |
| `job_files` | active ใดก็ได้ | owner/admin/sales/designer/production | ไม่เปิด (แทนที่ด้วยอัปโหลดใหม่) | ไม่เปิด |
| `brands` | *(ไม่แตะ — Stage 1 ทำไว้แล้ว)* active ใดก็ได้ | owner/admin เท่านั้น | owner/admin เท่านั้น | owner/admin เท่านั้น |
| `profiles` | ตัวเอง **หรือ** owner/admin เห็นทุกคน (ใหม่) | *(ไม่เปิด — สร้างผ่าน trigger เท่านั้น)* | owner/admin เท่านั้น (ใหม่) | ไม่เปิด |

`job_order_items`/`job_order_variants` ใช้ role list INSERT/UPDATE เดียวกับ `job_orders` เป๊ะ (เป็น child table ของกันและกัน ไม่มีเหตุผลให้สิทธิ์ต่างกัน) — เป็น judgment call ที่รายงานไว้ชัดเจนในหัวข้อ 8 เพราะ Spec ให้แค่ตัวอย่าง `job_orders` เป็นแม่แบบ ไม่ได้ระบุ role list ของตารางลูกไว้ตรง ๆ

`quotations` **ไม่ถูกแตะ** — ไม่อยู่ในรายการตาราง Spec section 1 แถว 46 เลย (เหตุผล: `confirm_quotation_to_job()` เป็น `SECURITY DEFINER` bypass RLS อยู่แล้ว และหน้า Quotation เดิมยังไม่ถูกแก้ใน Phase 1B — เปลี่ยน RLS ของมันจะเสี่ยงกระทบ UI เดิมโดยไม่จำเป็น)

---

## 3. ผลกระทบต่อระบบเดิม

**เงื่อนไขนี้สำคัญกว่าปกติมาก — อ่านคำเตือนด้านบนสุดของรายงานก่อนเสมอ**

ในทางเทคนิค ไฟล์นี้ **ไม่แตะข้อมูลใด ๆ เลย** เป็นการเปลี่ยนกฎการเข้าถึงล้วน ๆ — แต่ผลกระทบต่อ "การเข้าถึงได้จริง" นั้นรุนแรงกว่าทุก Stage ก่อนหน้ารวมกัน เพราะเป็นครั้งแรกที่ `job_orders`/`job_order_items`/ฯลฯ เปลี่ยนจาก "ใครก็ได้ที่ login แล้ว" เป็น "ต้อง active เท่านั้น" — ถ้าไม่มีใคร active บน Production ตอนรัน (สถานการณ์ปัจจุบันจริง เพราะ Owner ยังไม่ถูก seed) **หน้า Job Order/Quotation เดิมจะโหลดได้แต่ข้อมูลว่างเปล่าทันทีสำหรับทุกคน** เหมือนกับปัญหาที่ AS-IS เคยมี (ข้อ 1 ใน AS-IS) แต่ตอนนี้จะรุนแรงกว่าเพราะไม่มีใครผ่านเงื่อนไข `is_active` เลยสักคน

**หน้า Quotation ไม่กระทบ** (ตารางไม่ถูกแตะ) — แต่หน้า Job Order เดิม (ที่อ่าน `job_orders` โดยตรง) **จะกระทบทันทีถ้ารันโดยไม่มี Owner active**

---

## 4–5. Test ที่รัน และ ผลการรัน

**วิธีทดสอบ**: เหมือน Stage 1-4 — จำลอง schema เต็ม (`migration_v10→v23` ตัวจริงเป๊ะ) พร้อมผู้ใช้ทดสอบ 4 คน (`owner`-active, `sales`-active, `production`-active, `sales`-inactive)

| Test Group | ครอบคลุม | จำนวน | ผ่าน | ไม่ผ่าน |
|---|---|---|---|---|
| A. Owner ต้องยังทำทุกอย่างได้ (Stage 5 gate) | 10 การกระทำครบทุกตาราง | 10 | 10 | 0 |
| B. is_active=false เข้าอะไรไม่ได้จริง (Stage 5 gate) | 7 | 7 | 0 |
| C. Test #2 ซ้ำ (sales แก้ role คนอื่นไม่ได้) | Test #2 | 3 | 3 | 0 |
| D. Test #3 ซ้ำ (production insert brands ไม่ได้) | Test #3 | 1 | 1 | 0 |
| E. anon ยังถูกบล็อก | 1 | 1 | 0 |
| F. Role-list ตรง Spec (sales insert ได้, production insert ไม่ได้แต่ update ได้) | 3 | 3 | 0 |
| G. quotations ไม่ถูกแตะ ยังทำงานปกติ | 2 | 2 | 0 |
| **รวม** | **ครบ Test #2-3 + Stage 5 gate requirement ทั้งหมด** | **27** | **27** | **0** |

### รายละเอียดที่สำคัญ

- **Owner (active)**: SELECT/INSERT/UPDATE `job_orders`, INSERT `job_order_items`/`job_order_variants`/`job_files`, SELECT `job_status_history`/`brands`, SELECT **ทุกแถว** ของ `profiles` (ความสามารถใหม่), UPDATE `profiles.role` ของผู้ใช้คนอื่น — **ทำได้ครบทุกอย่างจริงหลัง Cutover** ✅ (Stage 5 gate #1)
- **User ที่ `is_active=false`**: SELECT `job_orders`/`job_order_items`/`job_files` ได้ **0 แถว** เสมอ, INSERT ถูกบล็อก, ไม่สามารถ self-promote ผ่าน UPDATE profiles ได้ (ไม่มี policy ไหนอนุญาต) ✅ (Stage 5 gate #2)
- **Test #2**: `role=sales` พยายาม UPDATE `profiles.role` ของคนอื่น (หรือแม้แต่ของตัวเอง) → ถูกปฏิเสธหมด เพราะ UPDATE policy อนุญาตแค่ owner/admin เท่านั้น (ไม่ใช่ self-update ด้วยซ้ำ) ✅
- **Test #3**: `role=production` พยายาม INSERT `brands` ตรงผ่าน client → ถูกปฏิเสธด้วย RLS จริง (ไม่ใช่แค่ UI ซ่อนปุ่ม) — พิสูจน์ว่า policy จาก Stage 1 ยังทำงานถูกต้องหลัง Cutover ✅
- `anon` ยังเข้าไม่ได้เหมือนเดิมทุกจุด (GRANT level ไม่เปลี่ยน) ✅
- Role list ตรงตาม Spec เป๊ะ: `sales` insert `job_orders` ได้ (อยู่ใน insert list), `production` insert ไม่ได้ (ไม่อยู่ใน insert list) แต่ update ได้ (อยู่ใน update list) ✅
- `quotations` ไม่ถูกแตะเลย — แม้แต่ user ที่ `is_active=false` ก็ยังอ่าน quotations ได้ปกติ (ตามคาด เพราะไม่อยู่ในขอบเขต Stage นี้) ✅

Log เต็มของการรันทดสอบ แนบเป็นไฟล์ `stage5_test_output.log` ให้ตรวจสอบได้

---

## 6. Rollback — วิธีคืนกลับ (ทดสอบจริงแล้ว)

รัน `rollback_v23.sql` — **ทดสอบจริงแล้วว่าสำเร็จไม่มี error**: `job_orders` กลับไปมี policy เดิม `auth_all_job_orders` (`using(true)`), `job_order_items`/`job_order_variants`/`job_status_history`/`job_files` กลับไปไม่มี policy เลย (deny-all เหมือนก่อน Stage 5), `profiles` เหลือแค่ `profiles_select_own`, ฟังก์ชัน `is_active_owner_or_admin()` ถูกลบออกจนหมด — ทดสอบยืนยันว่า user ที่ **ไม่มีแถว profiles เลยด้วยซ้ำ** ยัง SELECT `job_orders` ได้ปกติหลัง rollback (พิสูจน์ว่าคืนกลับสมบูรณ์จริง ไม่ใช่แค่ผิวเผิน)

**ถ้าเผลอรันบน Production แล้วทุกคนถูกล็อกออกจริง**: รัน `rollback_v23.sql` ทันทีผ่าน SQL Editor (Service Role เข้า SQL Editor ได้เสมอไม่ว่า RLS จะเป็นอย่างไร เพราะ Dashboard ใช้สิทธิ์ superuser ไม่ผ่าน RLS) จะคืนการเข้าถึงกลับมาได้ทันทีโดยไม่เสียข้อมูลแม้แต่แถวเดียว

**ก่อนรันจริงบน Production ขอให้ทำตาม Checklist นี้เสมอ (สำคัญกว่าทุก Stage ก่อนหน้า)**:
1. ✅ ยืนยันว่า `migration_v11` (Owner จริง) รันสำเร็จแล้ว และ Owner login ได้จริง
2. ทดสอบใน Staging ก่อนเสมอ (ถ้ามี) — ตามที่ Spec section 6 กำชับไว้ explicit ว่านี่คือจุดเสี่ยงที่สุด
3. รันนอกเวลาทำการ เผื่อกรณีต้อง rollback ด่วน
4. หลังรันแล้ว **ทดสอบทันที**: ให้ Owner login เข้าหน้า Job Order จริงว่าเห็นข้อมูลปกติ ก่อนปล่อยให้พนักงานคนอื่นใช้งานต่อ

---

## 7. สิ่งที่ยังไม่ได้ทำ (ตามขอบเขต Stage 5)

- ❌ Server Action/UI ที่ใช้ประโยชน์จาก RLS ใหม่นี้จริง (Stage 6 — `listProfiles()`/`updateRole()`/Job Order V2 UI)
- ❌ RLS ของ `quotations` (ตั้งใจไม่แตะ ตามที่ Spec ระบุ)

**2 จุดที่ยังเปิดค้างจาก Stage 1-4 — ตอนนี้กลายเป็น Blocker ของการ Deploy Stage 5 จริงแล้ว**:
1. 🔴 **อีเมล Owner จริงสำหรับ `migration_v11`** — ตอนนี้ไม่ใช่แค่ "ยังไม่เสร็จ" แต่เป็น **เงื่อนไขบังคับก่อนรัน `migration_v23.sql` บน Production** ตามที่อธิบายในคำเตือนต้นรายงาน
2. ⚠️ `middleware.ts`/Auth Guard — ยังไม่แตะเช่นเดิม (ไม่ใช่ Blocker ของ Stage 5 โดยตรง แต่ควรทำคู่กับ Owner seed ตาม Migration Plan ขั้นที่ 2 ของ Spec)

---

## 8. Deviation/Judgment Call จาก Spec ที่ต้องรายงาน

**จุดที่ 1 — บั๊กจริงที่พบระหว่างทดสอบ (แก้แล้ว)**: การออกแบบ policy `profiles_select_admin_all`/`profiles_update_admin_only` รอบแรกที่ผมเขียน ใช้ `exists (select 1 from profiles p2 where p2.id = auth.uid() and ...)` แบบ subquery ตรงบนตารางเดียวกัน — ทดสอบแล้วพบว่า Postgres โยน error `infinite recursion detected in policy for relation "profiles"` ทันที (เป็น known gotcha ของ RLS self-referencing table) และที่ร้ายแรงกว่านั้นคือ error นี้**ลามไปกระทบทุกตารางอื่นที่ subquery profiles ด้วย** (`job_orders`, `job_order_items` ฯลฯ ทั้งหมด SELECT ไม่ได้ไปด้วย) เพราะการ query `profiles` จากที่ไหนก็ตามต้อง evaluate policy ของ `profiles` เสมอ — **แก้โดยห่อเงื่อนไขไว้ในฟังก์ชัน `is_active_owner_or_admin()` แบบ `SECURITY DEFINER`** (หลักการเดียวกับ `next_number()`/`confirm_quotation_to_job()` — query ภายในฟังก์ชัน SECURITY DEFINER bypass RLS ของผู้เรียกได้ จึงไม่วนซ้ำ) ทดสอบซ้ำแล้วผ่านครบ 27/27 — **นี่คือบั๊กในการออกแบบของผมเอง ไม่ใช่จาก Spec** รายงานไว้ตรงนี้เพราะเป็นจุดที่ Local Testing จับได้ก่อนที่จะไปเป็นปัญหาจริงบน Production

**จุดที่ 2 — Judgment Call ที่ต้องรายงาน**: Spec section 2 ให้ตัวอย่าง Policy เต็มแค่ `job_orders` แล้วบอกว่า "ใช้รูปแบบเดียวกันปรับ role list ต่อ operation สำหรับ `job_order_items`, `job_order_variants`, `job_status_history`, `job_files`, `brands`" โดยไม่ได้ระบุ role list ที่แน่นอนของแต่ละตารางลูก — ผมใช้ role list INSERT/UPDATE **เดียวกับ `job_orders` เป๊ะ** สำหรับ `job_order_items`/`job_order_variants` (เป็น child table ที่ถูกสร้าง/แก้พร้อมกับ `job_orders` เสมอโดย role กลุ่มเดียวกัน) และให้ `job_files` INSERT ได้กว้างกว่าเล็กน้อย (รวม designer/production เพราะ `file_type` check constraint มี `artwork/production/qc` ที่ role เหล่านั้นต้องอัปโหลดเอง) — ไม่มี UPDATE/DELETE policy ให้ตารางลูกใดเลย (เกินความจำเป็นตามหลักที่ยึดมาตลอด)

**จุดที่ 3 — แก้ไขคอมเมนต์ที่เขียนผิดเองใน Stage 2**: `migration_v18.sql` (Stage 2) เขียนคอมเมนต์ไว้ว่า Policy ของ `job_files` "จะเพิ่มพร้อม Stage 6" — ตรวจ Spec section 1 แถว 46 ใหม่ในรอบนี้พบว่าจริง ๆ แล้ว `job_files` ถูกระบุชัดเจนว่าอยู่ใน `014_enable_rls_role_based.sql` (=Stage 5) จึงเพิ่ม Policy ให้ตาม Spec ในรอบนี้แทน — เป็นการแก้ไขข้อผิดพลาดของผมเองใน Stage ก่อนหน้า ไม่ใช่ความขัดแย้งของ Spec

ไม่มีจุดอื่นที่เบี่ยงจาก Spec เลย
