# C Style Apparel / CSCREEN ERP V2 — Final Architecture (Rev.4 / FROZEN)

> 🔒 **สถานะ: FROZEN** — อนุมัติแนวทางแล้ว ไม่เพิ่ม Module หรือ Feature ใหม่อีกในเอกสารนี้ การเปลี่ยนแปลงถัดจากนี้ทำผ่าน Implementation Specification ของแต่ละ Phase เท่านั้น
> เอกสารนี้ปรับจาก Rev.3 ตามการตรวจรอบสุดท้าย (3 จุดแก้ไขก่อน Freeze) — อ้างอิง `CSCREEN-AS-IS-Architecture.md`, Rev.2, Rev.3 ที่ทำไว้
> **ยังไม่มีโค้ด** — งานถัดไปคือ Implementation Specification สำหรับ Phase 1A/1B (เอกสารแยก) ก่อนเริ่มพัฒนาจริง

## สรุปการเปลี่ยนแปลงหลักจาก Rev.2 → Rev.3

| เปลี่ยนอะไร | เหตุผล |
|---|---|
| เพิ่ม **Job Status** เป็น status มิติที่ 4 (Active/On Hold/Completed/Cancelled) | Requirement #9 — แยกภาพรวมงานออกจาก Payment/Artwork/Production |
| เพิ่ม **Job Selling Price Snapshot** บน `job_orders` | Requirement #7 — กันไม่ให้กำไรงานเพี้ยนถ้า Quotation/Invoice ถูกแก้ทีหลัง |
| **แยก `payments` ออกจาก `receipts` เป็นคนละตาราง** (Rev.2 เคยรวมไว้ในตารางเดียว) | Requirement #15 กำหนดชัดว่า "ห้ามใช้ Receipt เป็น Payment Ledger หลัก" |
| Production Status **ไม่บังคับเรียงลำดับ** รองรับ Skip/Optional Stage | Requirement #10 — DTF/ปัก/Sublimation ไม่เดินขั้นตอนเดียวกับเสื้อสกรีนทั้งหมด |
| Stock เพิ่ม movement type **Return** และห้าม `materials.qty` แก้ตรงได้อีกทาง | Requirement #17 — ต้องมี Source of Truth เดียวจริง ๆ |
| Migration ยอมรับ **Legacy Job แบบ Snapshot ได้** ถ้า migrate เสี่ยงเกินไป ไม่บังคับ migrate ทุก record | Requirement #30 |
| เพิ่ม **Self-Audit ท้ายเอกสาร** เสนอจุดลด Click เพิ่มเติม | Requirement ข้อสุดท้ายของ NEXT OUTPUT |

## สรุปการแก้ไขรอบสุดท้าย Rev.3 → Rev.4 (FROZEN)

| จุดที่แก้ | จาก (Rev.3) | เป็น (Rev.4) | เหตุผล |
|---|---|---|---|
| **1. Payment Status** | 4 ค่า: Unpaid / Deposit Paid / Partially Paid / Paid | **3 ค่า**: Unpaid / Partially Paid / Paid — คำนวณอัตโนมัติจากยอดเทียบ `sales_total` เท่านั้น | Deposit เป็น "ประเภทของ Payment" (`payment_type`) ไม่ใช่สถานะยอดคงเหลือ — เพิ่มคอลัมน์ `payments.payment_type` (deposit/normal/final) แทน |
| **2. Production** | มีแค่ Production Status | เพิ่ม `job_orders.next_action` (text) — "งานนี้ต้องทำอะไรต่อ" | ยังไม่ทำ Production Routing/steps แบบโรงงาน แต่ต้องรู้ "ต้องทำอะไรต่อ" ไม่ใช่แค่ "อยู่ขั้นไหน" — แสดงบน Dashboard/Today ได้ |
| **3. Receipt Relationship** | `payments ||--o{ receipts` (รวมหลาย Payment เป็น 1 Receipt ได้) | **1 Receipt = 1 Payment** เท่านั้น (`receipts.payment_id` เป็น FK เดี่ยว บังคับ not null) | ลดความซับซ้อนของ V2 — ยังไม่ต้องมี junction table `receipt_payments`, เพิ่มทีหลังได้ถ้ามี Business Need จริง |

---

# 1. Final Menu Structure

### Desktop Sidebar

| กลุ่ม | เมนู |
|---|---|
| หลัก | Dashboard, Calendar |
| งานผลิต | **Job Order** (ปุ่ม "+ เปิดงานใหม่" เด่นบนสุด), Production |
| ลูกค้า & เสนอราคา | Customer, Quotation |
| การเงิน | Invoice, **Payment**, Receipt, Job Costing, Outstanding |
| คลัง | Stock |
| ไฟล์ | Files |
| การตลาด | Marketing |
| ตั้งค่า | Brands, Users & Roles, Categories |

### Mobile Bottom Navigation (5 ปุ่ม + FAB กลาง)

`🏠 หน้าแรก` · `📝 งาน` · **`➕ เปิดงานใหม่` (FAB กลาง)** · `📅 ปฏิทิน` · `☰ เมนู` (drawer → Customer/Finance/Files/Marketing/Settings)

---

# 2. Canonical Business Flow

```
Customer → Quotation → [ยืนยันรับงาน] → Job Order → Production → Complete
```

**Financial Flow แยกอิสระ เชื่อมกับ Job/Quotation ได้ทุกจุด ไม่บังคับลำดับ ไม่บังคับ Production ต้องรอ:**

```
Job / Quotation → Invoice (optional, สร้างได้ก่อน/หลัง/ไม่สร้างเลยก็ได้)
               → Payment (รับเงินได้ทุกจุด: มัดจำ/บางส่วน/เต็มจำนวน/เครดิต)
               → Receipt (ออกเอกสารจาก Payment เมื่อจำเป็น — ไม่ใช่ทุกครั้ง)
```

**Quick Job Path:**
```
Customer → [+ เปิดงานใหม่] → Job Order (Quotation = optional, Invoice = optional) → Production → Complete
```

ทั้งสอง path ลงเอยที่ Job Order โครงสร้างเดียวกัน — ต่างกันแค่ `quotation_id` มีค่าหรือ null

---

# 3. Confirm Job Flow (One Action)

ปุ่ม **"✅ ยืนยันรับงาน"** บน Quotation → RPC `confirm_quotation_to_job()` แบบ atomic ทำ 12 ข้อในทีเดียว (ตรงตาม Requirement #3):

| # | เกิดอะไรขึ้น |
|---|---|
| 1 | `quotations.status` → `Confirmed` |
| 2 | สร้าง `job_orders` ใหม่ |
| 3 | Copy Customer |
| 4 | Copy Product/Items → `job_order_items` |
| 5 | Copy Size → `job_order_variants` |
| 6 | Copy Quantity (รวมอัตโนมัติ) |
| 7 | Copy Selling Price → **Snapshot ลง `job_orders`** (ดู section 6) |
| 8 | Copy Requirement/หมายเหตุ |
| 9 | Copy Due Date |
| 10 | Link `job_orders.quotation_id` ↔ Quotation เดิม |
| 11 | เขียน `job_status_history` ("สร้างจาก Quotation") |
| 12 | Redirect เข้า Job Order ที่สร้างเสร็จทันที (`job_status = Active`, พร้อมเริ่ม Artwork) |

ถ้า Quotation ไม่มี Due Date → ถามแค่ 1 ช่องก่อนยืนยัน ไม่เปิดฟอร์มยาว

---

# 4. Quick Job Flow

ปุ่ม **"+ เปิดงานใหม่"** (FAB) → ฟอร์มสั้นสุด: ลูกค้า (เลือก/สร้าง inline) → รายการ/จำนวนคร่าว ๆ → ราคา (ถ้ารู้แล้ว) → กำหนดส่ง → ด่วนหรือไม่ → สร้างงาน

สร้าง `job_orders` โดย **`quotation_id = null`, `invoice_id = null`** — Job Order ทำงานได้ครบด้วยตัวเอง ไม่ต้องรอ Quotation/Invoice (Requirement #4) รายละเอียด Product/Size/Artwork กรอกเพิ่มทีหลังใน Job เดียวกันได้

**เสนอเพิ่ม (ลด Click สำหรับลูกค้าเก่า):** ปุ่ม "🔁 ทำซ้ำจากงานก่อนหน้า" ในฟอร์ม Quick Job — ถ้าลูกค้าเคยมีงานมาก่อน ให้เลือกงานเดิมมา pre-fill Product/Size/ราคาได้ทันที (ใช้บ่อยกับ "ลูกค้าเก่า/ตกลงราคากันแล้ว" ตามที่ระบุใน Requirement #4)

---

# 5. Job Order UX

**Core Module ของระบบ** — ต้องตอบทุกคำถามใน Requirement #6 แต่ **ห้ามเป็นฟอร์มยาว 2,000+ บรรทัดแบบเดิม**

แนะนำ 7 ส่วน (Tab บน desktop, Bottom-sheet/Accordion บนมือถือ — ไม่ยึดติด Tab ถ้า Mobile UX มีทางที่ดีกว่า ตามที่ระบุ):

| ส่วน | ตอบคำถามอะไร |
|---|---|
| **Overview** | Job No., Customer, งานอะไร/จำนวนรวม, Due Date, 🔴Urgent badge, **4 Status badge (Job/Payment/Artwork/Production)**, **🔜 Next Action เด่นบนสุดใต้ Status** (เช่น "รอสกรีนสีที่ 2", "ส่งร้านปัก 12 ก.ย."), การ์ดการเงินย่อ (ยอดขาย/จ่ายแล้ว/ค้าง), หมายเหตุ/ปัญหา, Quick Action Row |
| **Product / Size** | แบบ/สี/Size/ผ้า/เทคนิค/ตำแหน่งพิมพ์/จำนวนสี — ตาราง Size Matrix รวมยอดอัตโนมัติ |
| **Artwork** | รูป Reference/Mockup/Artwork + Artwork Status + ปุ่มอนุมัติ/ขอแก้ |
| **Production** | Production Status (เปลี่ยนได้อิสระ ไม่บังคับเรียง) + ช่องแก้ไข **Next Action / Production Note** ทุกครั้งที่เปลี่ยนสถานะ, รูป QC |
| **Files** | ไฟล์ทั้งหมดของงานนี้จาก Google Drive |
| **Cost** | Job Costing (Est./Actual), Revenue/Cost/Gross Profit/Margin%, ปุ่มเบิกวัตถุดิบ |
| **Activity** | Timeline จาก `job_status_history` — ทุกเหตุการณ์สำคัญ |

### Quick Action Row (ติดบน Overview ทุกจอ — Requirement #22)

`[🔄 เปลี่ยนสถานะ] [💰 รับเงิน] [💵 เพิ่มต้นทุน] [📦 เบิกของ] [📷 ถ่ายรูป] [🖼️ Upload Artwork] [📁 เปิด Drive] [🧾 ออก Invoice]`

ทุกปุ่มเปิดเป็น **Bottom Sheet** (มือถือ) / **Side Panel** (desktop) ไม่ออกจากหน้า Job Order — 1 Business Event ≈ 1 Action จริง

---

# 6. Payment Model

**แยก Payment ออกจาก Receipt ชัดเจน (Requirement #15):**

| Entity | คืออะไร |
|---|---|
| **`payments`** | **Ledger หลัก** — เหตุการณ์รับเงินจริงทุกครั้ง (มัดจำ/บางส่วน/เต็มจำนวน), รองรับหลายรายการต่อ Job/Invoice |
| **`receipts`** | เอกสารหลักฐาน (พิมพ์ให้ลูกค้า) — สร้างจาก **payment เดียวเท่านั้น** (1 Receipt = 1 Payment) เมื่อจำเป็น ไม่ใช่ทุกครั้งที่รับเงิน (ดูรายละเอียดใน section 15/Rev.4 fix #3) |

### payments
`id, code (PAY-YYMM-0001), job_order_id, invoice_id (nullable), amount, payment_type (deposit/normal/final), method (โอน/เงินสด/บัตร/QR), payment_date, reference (เลขอ้างอิง/slip), note, received_by, created_at`

**`payment_type` ≠ Payment Status:** `payment_type` เป็นแค่ label บอกว่าเงินก้อนนี้เป็นประเภทไหน (มัดจำ/งวดปกติ/งวดสุดท้าย) — ไม่ใช้คำนวณสถานะ ไม่ผูก logic ใด ๆ นอกจากแสดงผล UI

### ตัวอย่างตาม Requirement (Rev.4)
```
JOB-1001 (Sales Total 100,000)
  Payment 1: 20,000 — payment_type = deposit  → "รับมัดจำแล้ว 20,000 / ค้าง 80,000"
  Payment 2: 30,000 — payment_type = normal   → รวมรับแล้ว 50,000 / ค้าง 50,000
  Payment 3: 50,000 — payment_type = final    → รวมรับแล้ว 100,000 / ค้าง 0

→ payment_status คำนวณอัตโนมัติทุกครั้งที่มี payment ใหม่:
   0 = Unpaid, 0 < รับแล้ว < sales_total = Partially Paid, รับแล้ว ≥ sales_total = Paid
```

**Payment Status มี 3 ค่าเท่านั้น** (Unpaid / Partially Paid / Paid) **คำนวณอัตโนมัติ** จาก `SUM(payments.amount) เทียบกับ job_orders.sales_total` (ดู section 7) — ผู้ใช้ไม่มีช่องให้เปลี่ยน Payment Status เอง ไม่มี "Deposit Paid" เป็นสถานะแยก (Deposit คือ `payment_type` ของรายการ ไม่ใช่สถานะยอดรวม)

UI แสดงยอดละเอียดเสมอควบคู่ Payment Status badge เช่น `Partially Paid — รับมัดจำแล้ว 20,000 / ค้าง 80,000`

Quick Action **"💰 รับเงิน"** → Bottom Sheet กรอกจำนวน/ประเภท(มัดจำ/ปกติ/งวดสุดท้าย)/วิธีจ่าย → เรียก RPC `record_job_payment()` (insert payment + คำนวณ payment_status ใหม่จากผลรวม + log activity แบบ atomic) → เสนอปุ่ม "ออกใบเสร็จ" ต่อทันทีถ้าต้องการ (ไม่บังคับ, สร้าง Receipt จาก Payment รายการนี้รายการเดียว)

---

# 7. Status Model (4 มิติ แยกอิสระ)

| **Job Status** | **Payment Status** *(Rev.4: ลดเหลือ 3 ค่า)* | **Artwork Status** | **Production Status** |
|---|---|---|---|
| Active (กำลังดำเนินงาน) | Unpaid (ยังไม่ชำระ) | Not Started (ยังไม่เริ่ม) | Waiting (รอผลิต) |
| On Hold (พักงาน) | Partially Paid (ชำระบางส่วน) | Designing (กำลังออกแบบ) | Preparing (เตรียมงาน/เตรียมของ) |
| Completed (เสร็จสมบูรณ์) | Paid (ชำระครบ) | Waiting Customer Approval (รอลูกค้าอนุมัติ) | In Production (กำลังผลิต) |
| Cancelled (ยกเลิก) | | Revision (แก้ไขแบบ) | QC |
| | | Approved (อนุมัติแล้ว) | Ready to Deliver (พร้อมส่ง) |
| | | | Delivered (ส่งงานแล้ว) |

- **Job Status** = สถานะภาพรวม ไม่ผูกกับ 3 มิติล่าง แต่ใช้ "กำกับ" ทั้งระบบ — ถ้า Cancelled/Completed แล้ว อีก 3 มิติจะ read-only
- **อัตโนมัติ**: เมื่อ Production Status → `Delivered` ระบบ **auto-set Job Status → Completed** (ลด Click 1 ครั้ง ตามที่ขอให้เสนอในตอนท้าย)
- **Payment Status (Rev.4)**: มีแค่ 3 ค่า **Unpaid / Partially Paid / Paid** — คำนวณอัตโนมัติเสมอจาก `SUM(payments.amount)` เทียบ `job_orders.sales_total` (ไม่ให้ user เปลี่ยนตรง ๆ, ไม่มี "Deposit Paid" เป็นสถานะ) ส่วน "รับมัดจำแล้วเท่าไร" ดูได้จาก `payments.payment_type = deposit` และแสดงเป็นรายละเอียดยอดคู่กับ badge (ดู section 6)
- **Artwork/Production Status**: เปลี่ยนจาก Tab ที่เกี่ยวข้อง หรือจาก Production list โดยตรง — ทุกการเปลี่ยนของทั้ง 4 มิติ log ลง `job_status_history` พร้อม previous/new/changed_by/changed_at/note
- **Next Action (Rev.4 เพิ่มใหม่)**: `job_orders.next_action` (text อิสระ) — ไม่ใช่ status/enum แต่เป็นข้อความสั้นบอกว่า "งานนี้ต้องทำอะไรต่อ" แก้ได้ทุกครั้งที่เปลี่ยน Production Status (ไม่บังคับกรอก) — ดูรายละเอียดใน section 8

---

# 8. Production Flow (รองรับ Skip / Optional Stage)

**Production Status ไม่บังคับเดินเรียงลำดับเดียวกันทุกงาน** (Requirement #10) — งาน DTF บนเสื้อลูกค้านำมาเองอาจข้าม "เตรียมของ" ไปที่ "กำลังผลิต" ตรง ๆ, งานปักอาจไม่มี "QC" แยกจาก "กำลังผลิต"

**การออกแบบ**: Production Status เป็น **dropdown/quick-pick ที่เลือกค่าไหนก็ได้โดยตรง** (ไม่ใช่ stepper ที่บังคับกด "ถัดไป" ทีละขั้น) — หน้า Production/Job Order แสดงค่าปัจจุบันเด่น ๆ พร้อมปุ่มลัดไปสถานะถัดไปที่ "คาดว่า" จะเป็น (convenience) แต่ผู้ใช้ **ข้ามไปสถานะไหนก็ได้เสมอ**

**Mobile**: Tap เพื่อเปิด quick-pick (ไม่ใช้ drag-drop ที่ใช้ยากบนมือถือ), filter ด่วน: วันนี้ / ด่วน / ใกล้กำหนด / เลยกำหนด / รอ QC / กำลังผลิต

**ไม่ทำ Manufacturing Routing/MRP** — V2 ไม่เพิ่ม `production_steps` หรือ routing แบบ ERP โรงงาน (ยืนยันตาม Rev.4) เป้าหมายแค่ "รู้ว่างานอยู่ไหน ต้องทำอะไรต่อ" ตามที่ระบุ

### Next Action / Production Note (Rev.4 เพิ่มใหม่)

`job_orders.next_action` (text อิสระ, nullable) — คำตอบของคำถาม **"งานนี้ต้องทำอะไรต่อ"** แยกจาก Production Status (ที่บอกแค่ "อยู่ขั้นไหน"):

```
Production Status = In Production   |  Next Action = "รอสกรีนสีที่ 2"
Production Status = In Production   |  Next Action = "ส่งร้านปัก 12 ก.ย."
Production Status = Preparing       |  Next Action = "รอเสื้อจาก Supplier"
```

- แก้ไขได้จาก Production tab ของ Job Order (ช่องข้อความสั้น ติดกับ Production Status dropdown) — ไม่บังคับกรอกทุกครั้งที่เปลี่ยนสถานะ แต่ระบบเปิดให้แก้ทันทีในจุดเดียวกัน (ไม่ต้องเข้าอีกหน้า)
- **Dashboard/Today ต้องแสดง Next Action นี้ได้** ควบคู่กับชื่องาน/Production Status — เพื่อให้เจ้าของร้านเห็นภาพ "ต้องทำอะไรต่อวันนี้" ไม่ใช่แค่ "งานอยู่ไหน" (ตรงกับเป้าหมาย Rev.4)
- เปลี่ยนค่าทุกครั้ง log ลง `job_status_history` เหมือน 4-status อื่น ๆ (note = ค่าที่เปลี่ยน) เพื่อดู Timeline ย้อนหลังได้ว่า "next action" เคยเป็นอะไรมาก่อน

**Production History**: ทุกการเปลี่ยนสถานะ (ทั้ง 4 มิติ + next_action) บันทึกใน `job_status_history` (previous, new, changed_by, changed_at, note) — เปิด Job แล้วเห็น Timeline ย้อนหลังได้ (Requirement #11, #27)

---

# 9. Calendar Model

**ไม่ Duplicate ข้อมูล** — อ่านตรงจากแหล่งจริง:

| Event | แหล่งข้อมูล |
|---|---|
| Job Due Date / Overdue | `job_orders.due_date` |
| Artwork Deadline | `job_orders.artwork_due_date` |
| Urgent Job | `job_orders.is_urgent` |
| Production | `job_orders.production_status` (แสดงเป็น indicator บน event เดิม ไม่ใช่ event แยก) |
| Customer Appointment | `calendar_events` (nullable link → customer_id) |
| Marketing Content | `marketing_contents.scheduled_date` |
| Custom Event (ถ้าจำเป็น) | `calendar_events` (generic, ไม่ผูกอะไรก็ได้) |

**View**: Month / Week / Day
**Tap Event** → Bottom Sheet/Modal เปิด Job / Customer / Marketing Content ที่เกี่ยวข้องทันที

**สำคัญ**: แม้ Marketing UI เต็มจะอยู่ Phase 2 — **Data Model ของ `marketing_contents` + `calendar_events` ต้องออกแบบและสร้างตั้งแต่ Phase 1C** เพื่อไม่ต้องแก้ Calendar Architecture ซ้ำภายหลัง (Requirement #18 กำชับไว้ชัดเจน)

---

# 10. Google Drive / Files Model

**Google Drive = Source of Truth ของไฟล์จริง, Database = Metadata Index เท่านั้น**

### Folder Structure อัตโนมัติ (ระบบสร้างให้ ผู้ใช้ไม่ต้องสร้างเอง)
```
{CustomerCode}_{ชื่อลูกค้า}/
  └── {JobCode}_{รายการย่อ}/
       ├── Artwork/  ├── Mockup/  ├── Reference/  ├── Production/  └── QC/
```

### ตาราง `job_files`
`id, customer_id, job_order_id, file_type (artwork/mockup/reference/production/qc/customer_document/marketing), file_name, drive_file_id, drive_folder_id, url, uploaded_by, uploaded_at`

### Files Module (ไม่ใช่ Drive Clone)
Search by Job / Search by Customer / Filter File Type / Preview / Upload / Camera Upload / ปุ่ม "เปิดใน Google Drive" — เปิด Customer หรือ Job Order ต้องเห็นไฟล์ที่เกี่ยวข้องทันที (query `job_files`)

---

# 11. Job Costing Model

### Job Selling Price Snapshot (Requirement #7 — ใหม่ใน Rev.3)

ตอน Confirm Job (ทั้งจาก Quotation และ Quick Job) ให้ **Snapshot มูลค่าขาย** ลง `job_orders` โดยตรง ไม่อ้างอิง Quotation/Invoice แบบ dynamic อีกต่อไป (เพราะ Quotation แก้ได้, Invoice ออกได้หลายครั้ง, Payment แบ่งหลายงวด แต่ Job ต้องมีฐานราคาที่นิ่งสำหรับวิเคราะห์กำไร):

`job_orders.sales_subtotal, discount, sales_amount (=subtotal−discount, Ex VAT), vat_amount, sales_total (=sales_amount+vat, ยอดที่ลูกค้าต้องจ่ายจริง)`

### Cost Category
เสื้อสำเร็จ(Garment), ผ้า(Fabric), ตัด(Cutting), เย็บ(Sewing), Silk Screen, DTF, Sublimation, Embroidery, Outsource, Shipping, Packing, Other — เก็บใน `job_costs` (job_id, category, description, estimated_amount, actual_amount, supplier_id nullable, created_by, created_at)

### สูตรคำนวณ (ตามที่ระบุเป๊ะ ๆ)
```
Sales Amount (Ex VAT)  = job_orders.sales_amount        ← ฐานคำนวณกำไร (ไม่รวม VAT)
Estimated Cost         = SUM(job_costs.estimated_amount)
Actual Cost             = SUM(job_costs.actual_amount)
Estimated Profit        = Sales Amount − Estimated Cost
Actual Gross Profit     = Sales Amount − Actual Cost
Gross Margin %          = Actual Gross Profit / Sales Amount × 100
```

Outstanding (การเงิน) ใช้ `sales_total` (รวม VAT) เทียบกับ `SUM(payments.amount)` — คนละฐานกับ Gross Profit โดยตั้งใจ (ตามหลักบัญชีที่ถูกต้อง)

**Role**: ผู้ไม่มีสิทธิ์ View Cost จะไม่เห็น tab Cost และตัวเลข Cost ทั้งหน้า Overview เลย (ซ่อนทั้ง UI และกัน RLS)

---

# 12. Stock Movement Model

**`stock_movements` = Source of Truth เดียวเท่านั้น** — `materials.qty` เป็นแค่ cache ที่คำนวณจาก movement (Requirement #17 ย้ำว่าห้ามมี 2 ที่แก้ยอดแยกกันได้)

| Movement Type | เกิดตอนไหน | ref_type |
|---|---|---|
| **IN** | รับของเข้าจริง | `stock_in` |
| **OUT (Job Issue)** | เบิกวัตถุดิบเข้า Job | `job_issue` → ผูก `job_order_id` |
| **RETURN** *(ใหม่)* | คืนวัตถุดิบที่เบิกไปแต่ไม่ได้ใช้กลับเข้าสต๊อก | `job_issue` (movement ย้อนกลับ) |
| **ADJUSTMENT** | นับสต๊อกจริงแล้วปรับยอด | `manual_adjustment` |

`materials.qty` อัปเดตผ่าน Postgres trigger เท่านั้น (ไม่มีหน้าจอไหนแก้ `qty` ตรง ๆ ได้อีก) — ถ้าค่าไม่ตรงกันให้เชื่อผลรวมจาก `stock_movements` เสมอ

**ไม่ตัด Stock ตอนสร้าง Invoice** — ตัดเฉพาะกด "เบิกวัตถุดิบ" จาก Job Order เท่านั้น (เชื่อมกับ Job Costing อัตโนมัติ ดู section 11 — ลดกรอกซ้ำ) ไม่ทำ Multi-Warehouse

---

# 13. Marketing Model

**Phase 2 UI แต่ Data Model เตรียมตั้งแต่ Phase 1C** (ตามที่กำชับใน section 9)

### `marketing_contents`
`id, title, idea, platform (Facebook/TikTok/Instagram/Threads), content_type, caption, file_refs (jsonb array อ้างอิง job_files.id ที่เป็น artwork/video), scheduled_date, status (Idea/Draft/Ready/Posted), note, created_by, created_at`

แสดงบน Calendar หลักผ่าน `scheduled_date` — ไม่ Auto Post ใน V2

---

# 14. Database Relationship / ERD

```mermaid
erDiagram
    customers ||--o{ quotations : "has"
    customers ||--o{ job_orders : "has"
    customers ||--o{ invoices : "has"
    customers ||--o{ calendar_events : "optional"
    brands ||--o{ quotations : "prints as"
    brands ||--o{ invoices : "prints as"
    brands ||--o{ job_orders : "optional"
    quotations ||--o| job_orders : "confirm → creates (optional)"
    job_orders ||--o{ job_order_items : "has"
    job_order_items ||--o{ job_order_variants : "size x qty"
    job_orders ||--o{ job_files : "has"
    job_orders ||--o{ job_costs : "has"
    job_orders ||--o{ job_status_history : "log"
    job_orders ||--o{ payments : "receives"
    job_orders ||--o{ invoices : "optional, 0..n"
    invoices ||--o{ payments : "optional link"
    payments ||--o| receipts : "1 payment = 1 receipt (as needed)"
    materials ||--o{ stock_movements : "tracked by"
    job_orders ||--o{ stock_movements : "job_issue ref"
    suppliers ||--o{ stock_in : "supplies"
    suppliers ||--o{ cost_items : "price list"
    profiles ||--o{ job_orders : "assigned_to"
    profiles ||--o{ job_status_history : "changed_by"
    profiles ||--o{ payments : "received_by"
    marketing_contents ||--o{ calendar_events : "optional"
```

### สรุปความสัมพันธ์แบบข้อความ (สำหรับอ่านเร็ว)
- `job_orders` เชื่อม `quotations` แบบ **0..1** (มีหรือไม่มีก็ได้ — Quick Job)
- `job_orders` เชื่อม `invoices` แบบ **0..N** (ไม่มี Invoice เลยก็ได้, หรือมีหลายใบถ้าแบ่งบิล)
- `job_orders` เชื่อม `payments` แบบ **0..N** (รับเงินได้หลายครั้ง)
- `payments` เชื่อม `receipts` แบบ **0..1** (Rev.4: **1 Receipt = 1 Payment เท่านั้น** — ไม่ต้องออกใบเสร็จทุกครั้งที่รับเงิน แต่ถ้าออก ผูกกับ payment รายการเดียวเสมอ ไม่รวมหลาย payment เป็น 1 ใบเสร็จใน V2 — ยังไม่มี junction table `receipt_payments`, เพิ่มทีหลังได้ถ้ามี Business Need จริง)
- `job_orders` เชื่อม `job_order_items` แบบ **1..N**, แต่ละ item เชื่อม `job_order_variants` แบบ **1..N** (size matrix)
- `job_orders` เชื่อม `job_files`, `job_costs`, `job_status_history` แบบ **0..N** ทั้งหมด

---

# 15. KEEP / MODIFY / NEW / DEPRECATE Tables

### KEEP
`customers`, `suppliers`, `cost_items`, `settings`

### MODIFY

| ตาราง | เปลี่ยนอะไร |
|---|---|
| `job_orders` | ตัด `status` เดี่ยว → **4 คอลัมน์**: `job_status`, `payment_status` (Rev.4: 3 ค่า Unpaid/Partially Paid/Paid), `artwork_status`, `production_status`; `invoice_id` **nullable**; เพิ่ม `quotation_id` (nullable, ใช้จริง), `assigned_to`, `is_urgent`, `artwork_due_date`, `problem_note`, `brand_id`, **`next_action` (text, nullable — Rev.4 เพิ่มใหม่)**; **เพิ่ม Price Snapshot**: `sales_subtotal, discount, sales_amount, vat_amount, sales_total`; ย้าย size-matrix ออกจาก `items` jsonb → `job_order_items`/`job_order_variants` |
| `quotations` | เพิ่ม `brand_id`, `due_date`; ปรับ `status` enum: `Draft, Sent, Confirmed, Rejected/Cancelled` |
| `invoices` | เพิ่ม `job_order_id` (nullable, **0..N** — job อาจมีหลาย invoice), `brand_id`, `payment_terms_days` (0/7/15/30) |
| `receipts` | **ปรับบทบาทใหม่**: จากเดิม (และจาก Rev.2) ที่เป็น payment ledger → กลายเป็น **เอกสารอ้างอิง `payments`** เท่านั้น — Rev.4: `payment_id` เป็น FK เดี่ยว **NOT NULL** (**1 Receipt = 1 Payment เท่านั้น**, ไม่รองรับรวมหลาย Payment เป็น Receipt เดียวใน V2); ผูก `job_order_id`/`invoice_id` ได้ตรงผ่าน payment ที่อ้างถึง |
| `materials` | เปิด CRUD จริง, `qty` เป็น cache ที่แก้ผ่าน trigger จาก `stock_movements` เท่านั้น (ห้ามมีช่องแก้ `qty` ตรงในหน้า UI) |
| `stock_in` | บังคับ `material_id` จริง, insert `stock_movements(IN)` ทุกครั้ง |
| `transactions` | เพิ่ม `job_order_id` ใช้งานจริง สำหรับรายจ่ายทั่วไปที่อยากผูกงาน (แยกจาก `job_costs` ที่เป็นต้นทุนจำเพาะ) |

### NEW

| ตาราง | เหตุผล |
|---|---|
| `profiles` | Role จริง (#23) |
| `brands` | Multi-brand Template (#5) |
| `job_order_items` / `job_order_variants` | Product/Size Matrix แบบ query ได้ (#8) |
| `job_status_history` | Log 4-status + Activity Timeline (#11, #27) |
| **`payments`** | Payment Ledger แยกจาก Receipt (#15) — มี `payment_type` (deposit/normal/final) แยกจาก `payment_status` ที่คำนวณอัตโนมัติ (Rev.4) |
| `job_costs` | Job Costing Est./Actual (#16) |
| `stock_movements` | Stock Ledger เดียว (#17) |
| `job_files` | File Index (#14) |
| `marketing_contents` | Content Planner (#18) |
| `calendar_events` | นัดหมาย/กิจกรรมทั่วไป (#12) |
| `document_sequences` | Running Number แบบ Atomic (#26) |

**พิจารณาแล้วไม่เพิ่ม**: ตาราง `roles`/`permissions` แยก (เก็บเป็น constant พอ), `warehouses` (ไม่ทำ Multi-Warehouse), `production_steps`/Routing แบบโรงงาน (ใช้ `next_action` แบบ text พอ — Rev.4), **`receipt_payments`** junction table (Rev.4: 1 Receipt = 1 Payment พอ ไม่ต้องรองรับรวมหลาย Payment ใน V2 — เพิ่มทีหลังได้ถ้าจำเป็นจริง)

### DEPRECATE
- `job_orders.status` (เดี่ยว) → แทนด้วย 4 status ใหม่
- `job_orders.items` (jsonb size-matrix) → `job_order_items`/`job_order_variants` (Legacy record ที่ยัง migrate ไม่ครบ ดู section 19)
- `job_orders.reference_url`, `design_detail` (top-level) → `job_files`/`job_order_items`
- `quotations.job_order_id`, `receipts.job_order_id`/`transactions.job_order_id` เดิมที่ไม่เคยใช้จริง → แทนด้วยคอลัมน์ชื่อเดิมที่ใช้งานจริงตาม MODIFY
- Running number แบบ `MAX()+1` ฝั่ง client → `document_sequences` + RPC

---

# 16. Mobile Navigation / Mobile UX

- **Bottom Nav 5 ปุ่ม + FAB "เปิดงานใหม่"** กลางจอ
- **Card** แทน Table บนจอ < 768px
- **Bottom Sheet** สำหรับทุก Quick Action (เปลี่ยนสถานะ/รับเงิน/เพิ่มต้นทุน/เบิกของ/ถ่ายรูป)
- **Accordion** ทางเลือกแทน Tab บนจอแคบมาก
- **Tabs** สำหรับ Job Order 7 ส่วน (เลื่อนแนวนอน)
- **Sticky Action Bar** ปุ่ม Save/เปลี่ยนสถานะติดล่างจอ
- **Large Touch Target** (min 44×44px)
- **Camera Upload** ทุกจุดที่ต้องแนบรูป (ใช้ `CameraCapture.jsx` เดิม)
- **Desktop** ใช้งานเต็มรูปแบบเหมือนเดิม
- **PWA** (ต่อยอด `manifest.json` เดิม) — ไม่ทำ Native App

หน้าที่ต้อง Refactor ก่อนสุด (จาก AS-IS ไฟล์ใหญ่สุด/ใช้บ่อยสุด): **Job Order (84KB) → Invoice (52KB) → Quotation (43KB) → Receipt (32KB)**

---

# 17. Security / Role Model

- `profiles` (role: Owner/Admin/Sales/Designer/Production/Accounting) + **Middleware จริง** (ของเดิม `matcher: []` เป็น no-op) + Server Action เช็ก role ก่อนเขียนทุกครั้ง + RLS ตาม role (ไม่ใช่ "authenticated=true=admin" แบบเดิม)

| Role | View | Create | Edit | Delete | View Cost | View Finance |
|---|---|---|---|---|---|---|
| Owner | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Admin | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Sales | ✅ | ✅ | ✅ | ❌ | ❌ *(ปิดโดย default)* | ❌ |
| Designer | ✅ (Job: Artwork/Product) | — | ✅ (เฉพาะ tab ที่เกี่ยว) | ❌ | ❌ | ❌ |
| Production | ✅ (Job: Production) | — | ✅ (สถานะ/QC) | ❌ | ❌ | ❌ |
| Accounting | ✅ | ✅ (Finance/Cost) | ✅ | ❌ | ✅ | ✅ |

Sales/Designer/Production **ไม่เห็น Actual Cost และไม่เห็นเมนู Finance เลย** ทั้งที่ UI (ไม่ render) และ RLS (กันเรียก API ตรง) ตามที่กำชับใน Requirement #23

---

# 18. Development Phases

### Phase 1A — Foundation
Auth Guard จริง, `profiles`/Role พื้นฐาน, Server-side Business Logic Structure, Database Migration Structure (เตรียมตารางใหม่แบบ additive), Atomic Running Number (`document_sequences`)

### Phase 1B — Job Order V2
RPC `confirm_quotation_to_job()`, Quick Job, **Job Selling Price Snapshot**, Job Overview, Product/Size, Artwork, Google Drive/Files, Activity, Mobile Job UX

### Phase 1C — Production + Calendar
Artwork Status, Production Status (Skip/Optional Stage), **`next_action`/Production Note**, Status History, Today Work (รวม Next Action), Due/Overdue, Calendar, **เตรียม Data Model รองรับ Marketing Content ไว้ตั้งแต่ตอนนี้**

### Phase 1D — Payment + Cost + Stock
`payments` (payment_type: deposit/normal/final, payment_status auto-calc 3 ค่า), Outstanding, Job Costing (Est./Actual), Stock Movements, Material Issue to Job, Profit per Job

### Phase 2 — Business Tools
Marketing UI เต็มรูปแบบ, Customer 360, Dashboard V2, Finance Improvement, Multi-brand Document Template เต็มรูปแบบ, Receipt Improvements

### Phase 3 — Optimization
Reports, Performance, PWA Improvement, Automation เท่าที่จำเป็นจริง, Advanced Permission เฉพาะเมื่อจำเป็น

---

# 19. Migration Strategy

### หลักการ: Additive ก่อน, Cutover ทีละโมดูล, ห้าม Big Bang
1. สร้างตาราง/คอลัมน์ใหม่ทั้งหมดแบบไม่กระทบของเดิม
2. Migrate ข้อมูลเดิมด้วย script (ไม่ manual)
3. สลับ UI ทีละโมดูลตาม Phase — โมดูลที่ยังไม่ทำใช้หน้าจอเดิมไปพลาง ๆ ได้
4. แต่ละ Phase: **Build → Test → Deploy → ใช้งานจริง → ตรวจปัญหา → ไป Phase ถัดไป**

### Mapping สถานะเดิม → 4-Status ใหม่

| Status เดิม | Job Status | Payment Status | Artwork Status | Production Status |
|---|---|---|---|---|
| รอมัดจำ | Active | *(คำนวณจาก `deposit`/`receipts` จริง)* | Not Started | Waiting |
| รอออกแบบ | Active | *(เดิม)* | Designing | Waiting |
| รอทำไฟล์ | Active | *(เดิม)* | Approved | Preparing |
| สั่งของ | Active | *(เดิม)* | Approved | Preparing |
| กำลังสกรีน | Active | *(เดิม)* | Approved | In Production |
| แพ็คพร้อมส่ง | Active | *(เดิม)* | Approved | Ready to Deliver |
| ส่งงานแล้ว | **Completed** *(auto)* | *(มักชำระครบแล้ว)* | Approved | Delivered |

*Payment Status (Rev.4: 3 ค่า Unpaid/Partially Paid/Paid) ให้ script คำนวณจากข้อมูล `deposit`/`receipts` เดิมของแต่ละงาน แปลงเป็น `payments` record (ตั้ง `payment_type = deposit` ให้รายการที่เดิมเป็นมัดจำ) แล้วคำนวณ `payment_status` จากผลรวมเทียบ `sales_total` — ไม่ใช่เดาจาก production status เดิม*

### Legacy Job — ไม่บังคับ Migrate ทุก Record (Requirement #30)
ถ้า Job เก่าที่ข้อมูลอยู่ใน `items` jsonb ซับซ้อนเกินกว่าจะ migrate ขึ้น `job_order_items`/`job_order_variants` ได้ปลอดภัย 100% ให้ **เก็บเป็น Legacy Job แบบ Historical Snapshot ได้** (แสดงผลอ่านอย่างเดียวจาก jsonb เดิม, ไม่รองรับแก้ไขผ่าน UI ใหม่) — ใช้ schema ใหม่กับ **Job ใหม่ทั้งหมด** เป็นหลัก ไม่บังคับ migrate ย้อนหลังทุกใบถ้าความเสี่ยงสูงกว่าประโยชน์

### เลขที่เอกสาร
ไม่ renumber เอกสารเก่า — เลขรูปแบบใหม่ (`JOB-2609-0001`, `PAY-2609-0001` ฯลฯ) ใช้กับเอกสารที่สร้างใหม่เท่านั้น แนะนำทดสอบ migration script บน Supabase project สำรองก่อนรันกับข้อมูลจริง

---

# Self-Audit: ลด Click / Auto-create / Auto-copy / Auto-calculate เพิ่มเติมได้อีกหรือไม่?

ตรวจ Architecture ตามที่ขอ พบจุดที่ลดขั้นตอนเพิ่มได้อีก **8 จุด** (บางจุดรวมไว้ในเนื้อหาข้างบนแล้ว สรุปรวมที่นี่เพื่อให้เห็นภาพเดียว):

1. **Job Status → Completed อัตโนมัติ** เมื่อ Production Status = Delivered (ไม่ต้องกดปิดงานแยก) — รวมไว้ใน section 7
2. **Payment Status คำนวณอัตโนมัติ** จาก `payments` เสมอ ไม่มีปุ่มให้ user เปลี่ยนตรง ๆ (กันข้อมูลไม่ตรงกันด้วย) — รวมไว้ใน section 6
3. **"เบิกวัตถุดิบ" → เสนอ "เพิ่มต้นทุน" ให้อัตโนมัติ** (qty × cost_per_unit) ผู้ใช้กดยืนยันแทนพิมพ์ใหม่ — รวมไว้ใน section 12
4. **"🔁 ทำซ้ำจากงานก่อนหน้า"** ใน Quick Job — ลูกค้าเก่า/งานซ้ำ ไม่ต้องกรอก Product/Size/ราคาใหม่ทั้งหมด — รวมไว้ใน section 4
5. **รับเงินโดยยังไม่มี Invoice → เสนอ "สร้าง Invoice จากยอดนี้" ทันที** (ปุ่มเดียวหลังบันทึก Payment) แทนที่ต้องแยกไปสร้าง Invoice เองทีหลัง
6. **เปลี่ยน Production Status → QC → เสนอถ่ายรูป QC ทันทีในหน้าเดียว** (รวม "เปลี่ยนสถานะ" + "แนบรูป" เป็น flow เดียว แทนที่ต้องเข้า 2 Action แยกกัน)
7. **Dashboard "งานวันนี้" รวมทุกเกณฑ์ไว้ list เดียว** (due_date=วันนี้ OR artwork_due_date=วันนี้ OR assigned_to=ผู้ใช้ปัจจุบัน) พร้อมแสดง **Next Action** ของแต่ละงานติดในรายการเดียวกัน (ไม่ต้องเปิดเข้า Job ทีละใบเพื่อดูว่าต้องทำอะไรต่อ) แทนที่ต้องเปิดหลาย filter แยกกันเพื่อดูภาพวันนี้
8. **Quotation เดิมของลูกค้า → จำ Brand ที่เลือกล่าสุดของลูกค้ารายนั้น** เป็นค่า default เวลาสร้าง Quotation/Invoice ใบถัดไป (ลดการเลือก Brand ซ้ำสำหรับลูกค้าประจำ)

จุดที่ 1–4, 6–7 แนะนำใส่ตั้งแต่ Phase 1B–1D (ทำพร้อมโมดูลหลักอยู่แล้ว ไม่เพิ่มงานมาก) ส่วนจุดที่ 5, 8 เหมาะเป็น Phase 2 (ต้องรอ Invoice/Brand module เสถียรก่อน)

---

## Appendix — สิ่งที่ยืนยันว่า "ไม่ทำ" ใน V2 (Requirement #28)
Sales Order แยก, Delivery Order แยก, General Ledger, Balance Sheet, Payroll, HR, MRP, BOM ซับซ้อน, Machine Planning, Multi-Warehouse, Advanced Approval Workflow, CRM Pipeline ใหญ่, Auto Social Posting, Native Mobile App, Microservices — **ห้ามเพิ่ม Feature เพียงเพราะ ERP ทั่วไปมี**
