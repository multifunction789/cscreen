# CSCREEN ERP — Current System Architecture (AS-IS)

> จัดทำจากการอ่าน Source Code จริงทั้งหมดใน `C:\Projects\cscreen` (โปรเจกต์ที่ deploy อยู่ที่ cscreen.vercel.app) เมื่อวันที่ 10 ก.ย. 2569
> หลักการ: ไม่เดาข้อมูล — ทุกข้อความอ้างอิงจากไฟล์จริง ถ้าหาไม่เจอจะระบุว่า **"ไม่พบ"**
> เอกสารนี้มีไว้เพื่อส่งต่อให้ AI ตัวอื่นใช้วางแผนออกแบบ CSCREEN ERP V2 ต่อ — **ยังไม่มีการแก้โค้ดหรือเสนอฟีเจอร์ใหม่ใด ๆ ในเอกสารนี้**

---

## 1. Tech Stack ปัจจุบัน

| ส่วน | รายละเอียด |
|---|---|
| Frontend Framework | **Next.js 16.2.6** (App Router) — หมายเหตุ: มี `AGENTS.md` เตือนไว้ในโปรเจกต์ว่า "This is NOT the Next.js you know — breaking changes จาก training data" เนื่องจากเป็นเวอร์ชันใหม่มาก |
| UI Library | **React 19.2.4** / **react-dom 19.2.4** |
| Styling | Tailwind CSS 4 (`@tailwindcss/postcss`) ประกอบกับ **inline `style={{}}` object เป็นหลัก** ในเกือบทุกหน้า (ไม่ได้ใช้ Tailwind utility class เป็นหลัก) + `app/globals.css` สำหรับ CSS variables (`--primary`, `--bg` ฯลฯ) และ class กลาง เช่น `.btn`, `.card`, `.badge` |
| Backend | **ไม่มี backend แยก** — ไม่มี Express/Nest/Server ต่างหาก ใช้ Next.js API Routes เพียง 3 endpoint (เฉพาะ Google Drive) เท่านั้น ส่วน CRUD ข้อมูลธุรกิจทั้งหมดยิงจาก **client component ไปที่ Supabase โดยตรง** (ไม่มี Server Actions, ไม่มี `'use server'` ในโปรเจกต์เลย) |
| Database | **Supabase (Postgres)** ผ่าน `@supabase/supabase-js ^2.106.0` และ `@supabase/ssr ^0.10.3` (แต่ในโค้ดใช้แค่ `createBrowserClient` เท่านั้น — ไม่พบการใช้ server client / SSR client จริง) |
| Authentication | **Supabase Auth** (email + password ผ่าน `supabase.auth.signInWithPassword`) — ดูรายละเอียดช่องโหว่ที่ section 8 |
| Hosting / Deployment | **Vercel** (มีโฟลเดอร์ `.vercel` และ deploy อยู่ที่ cscreen.vercel.app) |
| File Storage | Supabase Storage (buckets: `job-images`, `stock-images`, `wht-files`) + Google Drive (ผ่าน Service Account, สำหรับไฟล์งานลูกค้า) |
| Library สำคัญอื่น ๆ | `googleapis ^173.0.0` + `google-auth-library` (Google Drive API), `recharts ^3.8.1` (กราฟ), `xlsx ^0.18.5` (export Excel), `html2canvas ^1.4.1` (export รูป/print) |
| Dev Tooling | TypeScript `^5` (ใช้จริงแค่ไม่กี่ไฟล์ — ดู "Version" ด้านล่าง), ESLint `^9` + `eslint-config-next 16.2.6` |
| Version สำคัญ | Next `16.2.6`, React `19.2.4`, Node target ES2017 (tsconfig) |

**หมายเหตุสำคัญ:** โค้ดเกือบทั้งหมด (~95%) เป็น `.jsx` ธรรมดา ไม่ใช่ TypeScript จริง ๆ — ไฟล์ `.ts`/`.tsx` มีแค่ `app/layout.tsx`, `app/page.tsx`, `middleware.ts`, `next.config.ts` เท่านั้น ดังนั้น business logic (การคำนวณ VAT/WHT, running number ฯลฯ) **ไม่มี type-checking ใด ๆ คุ้มครองเลย**

---

## 2. โครงสร้างโปรเจกต์

```
cscreen/
├── app/
│   ├── (auth)/login/page.jsx          — หน้า Login (public group, ไม่มี layout ร่วมกับ dashboard)
│   ├── (dashboard)/                    — route group หลัก ใช้ layout.jsx ร่วมกัน (Sidebar+Topbar+ErrorBoundary)
│   │   ├── layout.jsx
│   │   ├── dashboard/page.jsx
│   │   ├── customers/page.jsx
│   │   ├── quotation/page.jsx
│   │   ├── invoice/page.jsx
│   │   ├── receipt/page.jsx
│   │   ├── joborder/page.jsx           — ใหญ่สุดในระบบ (~84KB, 2,500+ บรรทัด)
│   │   ├── production/page.jsx
│   │   ├── stock/page.jsx
│   │   ├── stock-in/page.jsx
│   │   ├── supplier/page.jsx
│   │   ├── finance/page.jsx
│   │   ├── taxdocs/page.jsx
│   │   ├── report/page.jsx
│   │   ├── cost/page.jsx
│   │   └── excel/page.jsx
│   ├── api/drive/
│   │   ├── customer-folder/route.js    — POST: สร้าง Drive folder ให้ลูกค้า
│   │   ├── folder/route.js             — POST: legacy endpoint (เรียก logic เดียวกับด้านบน)
│   │   └── upload/route.js             — POST: อัปโหลดไฟล์ขึ้น Drive
│   ├── layout.tsx                      — Root layout (metadata, manifest, font)
│   ├── page.tsx                        — redirect("/") → "/dashboard"
│   └── globals.css
├── components/
│   ├── charts/ (CustomerCharts, ExpenseChart, MonthlyReportChart, RevenueChart) — recharts wrapper (dynamic import, ssr:false)
│   ├── layout/ (Sidebar.jsx, Topbar.jsx)
│   ├── ui/ (CameraCapture.jsx, FileDropZone.jsx, LoadingSpinner.jsx)
│   └── ErrorBoundary.jsx               — React error boundary ครอบ children ใน dashboard layout
├── lib/
│   ├── db.js          — "data access layer" รวมทุกฟังก์ชัน query Supabase ของระบบ (ตัวเดียวทั้งหมด)
│   ├── supabase.js    — browser Supabase client (⚠️ มี URL/anon key hardcode เป็น fallback ในซอร์ส)
│   ├── drive.js        — Google Drive helper ฝั่ง server (ใช้ Service Account)
│   ├── driveClient.js  — wrapper เรียก /api/drive/* จากฝั่ง client
│   ├── shop.js         — ค่าคงที่ร้าน (ชื่อ/ที่อยู่/เลขภาษี/บัญชีธนาคาร) + ฟังก์ชันแปลงวันที่ พ.ศ.
│   └── docUtils.js     — printDoc / exportJpeg (html2canvas) / shareDoc (LINE/FB) / uploadFile (Storage + fallback base64)
├── supabase/
│   ├── schema.sql       — schema ตั้งต้น (v1) 9 ตาราง + RLS
│   ├── migration_v2.sql … migration_v9.sql — ALTER แบบไล่เวอร์ชัน (ไม่ได้ใช้ Supabase CLI migration system)
│   └── seed.sql          — ข้อมูลตัวอย่าง
├── scripts/add-supplier-to-transactions.mjs — สคริปต์เฉพาะกิจ เพิ่มคอลัมน์ `supplier_id` ให้ transactions (⚠️ มี Supabase URL/key hardcode และ**ไม่ถูกบันทึกไว้ในไฟล์ migration ใด ๆ**)
├── middleware.ts        — no-op (matcher: []) — ไม่ได้ป้องกัน route ใด ๆ เลย
└── public/               — โลโก้, ไอคอน, manifest.json (PWA), รูปตัวอย่าง
```

### Page / Route ทั้งหมด
`/login`, `/dashboard`, `/customers`, `/quotation`, `/invoice`, `/receipt`, `/joborder`, `/production`, `/stock`, `/stock-in`, `/supplier`, `/finance`, `/taxdocs`, `/report`, `/cost`, `/excel` — รวม **16 หน้า** ทุกหน้าเป็น `'use client'` component เดี่ยว ๆ ไม่มี server component ที่ทำงานจริงนอกจาก root layout

### API / Server Action / Service ที่มี
- **Server**: มีแค่ 3 API Routes (`POST /api/drive/customer-folder`, `POST /api/drive/folder`, `POST /api/drive/upload`) — ทั้งหมดเกี่ยวกับ Google Drive เท่านั้น
- **Server Actions**: ไม่พบ (`'use server'` ไม่มีในโปรเจกต์)
- **Data access**: ทุกอย่างอื่นเรียกผ่าน `lib/db.js` ซึ่งเป็น wrapper บาง ๆ รอบ `supabase-js` query builder ทำงานฝั่ง browser ล้วน ๆ

---

## 3. Module ในระบบปัจจุบัน

| Module | ทำอะไร | เชื่อมกับ Module ไหน | สถานะ |
|---|---|---|---|
| **Dashboard** | สรุป KPI (รายรับ/รายจ่าย/กำไร/งาน active/เลยกำหนด), กราฟรายรับ-รายจ่าย 6 เดือน, สินค้าขายดี, งานด่วน | ดึงจาก Job Order + Transactions + Customers | ✅ เสร็จสมบูรณ์ (ข้อมูลจริงทั้งหมด) |
| **Customer** | CRUD ลูกค้า, สร้าง Google Drive folder อัตโนมัติตอนสร้างลูกค้าใหม่ | อ้างอิงจาก Quotation/Invoice/Job Order/Receipt | ✅ เสร็จสมบูรณ์ |
| **Quotation** | สร้าง/แก้ใบเสนอราคา, คำนวณ VAT/ส่วนลด, พิมพ์/แชร์, แปลงเป็น Invoice | → Invoice (convert) | ✅ เสร็จสมบูรณ์ |
| **Invoice** | สร้าง/แก้ใบแจ้งหนี้ (จากศูนย์หรือจาก Quotation), คำนวณ VAT/WHT/มัดจำ, ตัดสต๊อกวัตถุดิบถ้า item ผูกกับ material, แปลงเป็น Job Order และ/หรือ Receipt | ← Quotation, → Job Order, → Receipt | ✅ เสร็จสมบูรณ์ (แต่การตัดสต๊อกใช้งานได้จริงจำกัด ดู section 10/11) |
| **Receipt** | ออกใบเสร็จจาก Invoice, ยืนยันรับเงิน (สร้าง Transaction รายรับอัตโนมัติ), แนบไฟล์ | ← Invoice, → Transactions | ✅ เสร็จสมบูรณ์ |
| **Job Order** | ใบงานผลิต: ตาราง size matrix, สี/ผ้า/เทคนิคสกรีน, แนบรูป reference/mockup/artwork/QC (ขึ้น Supabase Storage หรือ Google Drive), พิมพ์เอกสาร 3 หน้า, ปฏิทินงาน | **ต้องอ้างอิง Invoice เสมอ** (invoice_id required), → Production | ✅ เสร็จสมบูรณ์ (ซับซ้อนสุดในระบบ) |
| **Production** | ติดตามสถานะงานแบบ Kanban (ลาก-วาง) และ Timeline | อ่าน/แก้ status ของ Job Order | ✅ เสร็จสมบูรณ์ |
| **Stock (สต๊อกวัตถุดิบ)** | แสดงสต๊อกคงเหลือ, แจ้งเตือนต่ำกว่าขั้นต่ำ, Fast/Slow moving (tab UI มีแต่ยังไม่ตรวจสอบเนื้อหาเต็ม) | อ่านจาก `materials` | ⚠️ **อ่านอย่างเดียว — ปุ่ม "+ เพิ่มรายการ" ไม่มี backend (ไม่มี onClick handler เลย)**, ไม่มีฟังก์ชัน insert/update material ใน `lib/db.js` เลย |
| **Stock-in (รับสินค้าเข้า)** | บันทึกรายการรับวัตถุดิบเข้า, แนบรูป, auto-gen เลข Lot | insert เข้า `stock_in` | ⚠️ เสร็จสมบูรณ์ในแง่การบันทึก แต่ **ไม่เชื่อมกับตาราง `materials`** (`material_id` ถูกส่งเป็น `null` เสมอในโค้ดปัจจุบัน) ดังนั้นสต๊อกที่รับเข้าไม่ได้ไปอัปเดตยอดคงเหลือจริง |
| **Supplier** | CRUD ซัพพลายเออร์, จัดหมวดหมู่ (settings), สรุปยอดใช้จ่ายต่อราย | ใช้ประกอบใน Stock-in / Cost / Finance | ✅ เสร็จสมบูรณ์ |
| **Finance (รายรับ-รายจ่าย)** | บันทึกรายการเงินเข้า-ออกด้วยมือ, จัดการประเภทรายจ่าย (settings), แนบไฟล์ WHT, กราฟรายจ่าย | อ่าน/เขียน `transactions`, อ่าน Invoice/Supplier | ✅ เสร็จสมบูรณ์ (แต่เป็นบัญชีแบบ cash เข้า-ออก ไม่ผูกกับต้นทุนงานจริง) |
| **Tax Docs (เอกสารภาษี)** | รวม VAT ซื้อ/ขาย, WHT, และไฟล์แนบทั้งหมด | อ่านจาก `stock_in`/`invoices`/`receipts` | ✅ เสร็จสมบูรณ์ (read-only summary + upload ไฟล์ WHT) |
| **Report (รายงานรายเดือน)** | รายงานสรุปรายเดือน | อ่านข้อมูลรวม | ✅ (read-only) |
| **Cost (เปรียบเทียบต้นทุน)** | เปรียบเทียบราคาซื้อ/ขายต่อรายการจากหลาย supplier, หา margin สูงสุด | อ่าน/เขียน `cost_items` | ✅ เสร็จสมบูรณ์ **แต่แยกขาดจาก Job Order/Invoice โดยสิ้นเชิง** — ไม่ใช่ระบบต้นทุนต่องานจริง |
| **Excel (ดึงรายงาน Excel)** | Export ข้อมูล 8 ประเภท (Job Order, Quotation, Receipt, Customer, Stock, Stock-in, Finance, Supplier) เป็น .xlsx | อ่านทุกตารางหลัก | ✅ เสร็จสมบูรณ์ (read-only export) |
| **Login/Auth** | เข้าสู่ระบบด้วย email/password ผ่าน Supabase Auth | — | ⚠️ ใช้งานได้ แต่ **ไม่มีการบังคับใช้จริงในระดับ route/page** ดู section 8 |

---

## 4. Database Structure

**รวม 11 ตาราง** (schema.sql 9 ตาราง + migration v2 เพิ่ม `invoices`, `settings`) ไม่พบ Views / Functions / Triggers ที่ custom (ใช้แค่ `gen_random_uuid()` ของ Postgres สำหรับ PK)

### customers
- `id` PK (uuid)
- `code` unique — เช่น `C-001` (gen ฝั่ง client: MAX+1)
- `name`, `type` (default `'บุคคลธรรมดา'`), `contact`, `phone`, `email`, `address`, `created_at`
- `tax_id`, `platform`, `notes`, `line` *(v2)*
- `contact_person` *(v4)*
- `drive_folder_id` *(v9 — เก็บ Google Drive folder id ของลูกค้า)*
- **หมายเหตุ:** ค่า `type` ที่ schema.sql คอมเมนต์ไว้ (`นิติบุคคล | บุคคลธรรมดา | หน่วยงาน`) ไม่ตรงกับตัวเลือกจริงใน UI ปัจจุบัน (`บุคคลธรรมดา, นิติบุคคล, หน่วยงานราชการ, Dealer`)

### suppliers
- `id` PK, `code` unique (`SUP-001`), `name`, `category`, `contact`, `phone`, `email`, `rating` (1-5, default 3), `notes`, `created_at`
- `address`, `tax_id` *(v3)*

### materials  — ⚠️ ไม่มี insert/update ใน `lib/db.js` เลย (ดู section 11)
- `id` PK, `code` unique (`M-001`), `name`, `category`, `unit` (default `'ตัว'`), `qty`, `min_qty`, `cost_per_unit`, `created_at`

### stock_in
- `id` PK, `code` unique (`SI-0001`), `material_id` FK→materials *(ในทางปฏิบัติเป็น `null` เสมอ)*, `supplier_id` FK→suppliers, `qty`, `cost_per_unit`, `total` (คำนวณฝั่ง app), `note`, `received_by` (default `'คุณปลา'`), `received_at`, `created_at`
- `category`, `image_url` *(v4)*
- `shipping_cost` *(v5)*
- `item_name`, `vat_pct`, `lot_number`, `note` *(v6 — `note` ซ้ำกับของเดิม)*

### job_orders — Core ของระบบ
- `id` PK, `code` unique (`JO-0001`), `customer_id` FK→customers, `item_desc`, `status` (default `'รอมัดจำ'`), `total`, `deposit`, `due_date`, `note`, `created_at`
- `qty`, `unit_price`, `invoice_id` FK→invoices *(v2 — **required** ในฟอร์มปัจจุบัน)*
- `updated_at`, `items` jsonb default `[]` *(v3 — payload หลักของ Job Order ดูด้านล่าง)*
- `image_url`, `document_date` *(v5)*
- `design_detail` jsonb, `reference_url` *(v9 — ถูกแทนที่บางส่วนด้วย `items.reference_images[]` แล้วในทางปฏิบัติ)*

โครงสร้างข้อมูลใน `items` (jsonb, ไม่มี schema บังคับระดับ DB):
```
{
  type: 'size_matrix',
  sizes: ['SS','S','M','L','XL','2XL',...],
  rows: [{ style, qtys: { [size]: qty } }],
  fabric_type, shirt_color, screen_color, production_note,
  mockup_images: [url], artwork_images: [url], reference_images: [url],
  design_detail: { size, position, color_count, technique, special },
  finish_photos: [{ url, label }],           // รูป QC
  drive_folders: { jobFolderId }
}
```

### quotations
- `id` PK, `code` unique (`QT-0001`), `customer_id` FK→customers, `item_desc`, `total`, `status` (default `'รออนุมัติ'`), `valid_until`, `job_order_id` FK→job_orders *(**ไม่ถูกใช้จริง** — quotation เชื่อมไป invoice ไม่ใช่ job order)*, `created_at`
- `items` jsonb default `[]` *(v3)*
- `subtotal`, `discount`, `vat_pct`, `vat_amount`, `notes` *(v8)*
- **หมายเหตุ:** status จริงที่ใช้ในโค้ดคือ `รออนุมัติ | อนุมัติแล้ว | แปลงเป็น Invoice | ปฏิเสธ` — คอมเมนต์ใน schema.sql เขียนผิดเป็น "แปลงเป็น JO"

### invoices *(v2)*
- `id` PK, `code` unique (`INV-0001`), `customer_id` FK, `quotation_id` FK→quotations, `items` jsonb, `subtotal`, `discount`, `vat_pct`, `vat_amount`, `total`, `status` (default `'รอชำระ'`), `due_date`, `notes`, `created_at`
- `wht_pct`, `wht_amount`, `jo_created` boolean *(v3)*
- `wht_file_url`, `document_date` *(v5)*
- `deposit_pct` (default 50), `deposit_amount` *(v7)*

`items` jsonb: `[{ desc, qty, price, amount, material_id?, sizes:{size:qty} }]`

### receipts
- `id` PK, `code` unique (คอมเมนต์ schema.sql ว่า `RC-0001` แต่โค้ดจริง gen เป็น `REC-XXXX`), `customer_id` FK, `job_order_id` FK→job_orders *(**ไม่ถูกใช้จริง**)*, `total`, `paid` boolean, `payment_method`, `paid_at`, `created_at`
- `invoice_id` FK→invoices *(v2 — ใช้จริงสำหรับ join)*
- `file_url` *(v5)*, `document_date` *(v5)*

### transactions
- `id` PK, `code` unique, `description`, `type` (`รายรับ` | `รายจ่าย`), `amount`, `category`, `job_order_id` FK→job_orders *(**ไม่ถูกใช้จริง**)*, `transaction_date`, `created_at`
- `invoice_id` FK→invoices *(v2, ถูกเพิ่มซ้ำอีกครั้งใน v5)*
- `category`, `note` *(v5 — `category` ซ้ำกับ schema.sql เดิม)*
- `supplier_id` FK→suppliers — **เพิ่มผ่านสคริปต์เฉพาะกิจ `scripts/add-supplier-to-transactions.mjs` ไม่ได้อยู่ใน migration_v*.sql ใด ๆ เลย (schema drift)**

### cost_items
- `id` PK, `item_name`, `supplier_id` FK→suppliers, `buy_price`, `sell_price`, `is_best` boolean, `created_at`
- `item_type` *(v5)*
- ไม่มี FK เชื่อมกับ job_orders/materials — เป็นเครื่องมือเปรียบเทียบราคาแยกอิสระ

### settings *(v2, key-value store)*
- `key` PK (text), `value` jsonb
- ใช้เก็บ `supplier_categories` และ `expense_types` (list ที่แก้ไขได้จาก UI)

### ENUM / Status ที่ใช้จริงทั้งหมด
- **job_orders.status**: `รอมัดจำ, รอออกแบบ, รอทำไฟล์, สั่งของ, กำลังสกรีน, แพ็คพร้อมส่ง, ส่งงานแล้ว` (Kanban ใช้ 7 ค่านี้) — schema.sql คอมเมนต์ไว้เพิ่ม `สั่งผลิต, เลยกำหนด` แต่ `เลยกำหนด` ปัจจุบันคำนวณสดจาก `due_date` ไม่ใช่ค่าที่ set จริงในคอลัมน์ status
- **quotations.status**: `รออนุมัติ, อนุมัติแล้ว, แปลงเป็น Invoice, ปฏิเสธ`
- **invoices.status**: default `รอชำระ` (ไม่พบ workflow เปลี่ยนสถานะอื่นในโค้ดนอกจากค่าเริ่มต้น)
- **receipts.paid**: boolean (`false`→`true` เมื่อกดยืนยันรับเงิน), `payment_method`: `โอน, เงินสด, บัตรเครดิต, QR Code`
- **transactions.type**: `รายรับ, รายจ่าย`
- **customers.type**: `บุคคลธรรมดา, นิติบุคคล, หน่วยงานราชการ, Dealer`
- **customers.platform**: `Walk-in, Line, Facebook, Instagram, Referral, อื่น ๆ`

### Running Number ทั้งหมด (สร้างฝั่ง client, ไม่ใช่ DB sequence)
`C-XXX` (customers), `SUP-XXX` (suppliers), `SI-XXXX` (stock_in, min 1001), `QT-XXXX` (quotations, min 1001), `INV-XXXX` (invoices, min 1001), `JO-XXXX` (job_orders, min 1001), `REC-XXXX` (receipts, min 1001), `TX-<timestamp>` หรือ `TX-<Date.now()>` (transactions — วิธี gen ไม่เหมือนตัวอื่น), `LOT-YYYYMMDD-XXX` (stock_in lot_number)
ทุกตัวคำนวณจาก `MAX(เลขที่มีอยู่ใน state ปัจจุบันของ browser) + 1` แล้วชนกับ `UNIQUE` constraint เท่านั้นถ้าซ้ำ — **ไม่มีการล็อกหรือ retry เมื่อชนกัน**

### Storage Buckets (พบใน code แต่ไม่มี SQL/policy ที่ track ไว้)
`job-images`, `stock-images`, `wht-files` — สันนิษฐานว่าเป็น public read (โค้ดเรียก `getPublicUrl()` ตรง ๆ โดยไม่ผ่าน signed URL) — **ต้องสร้างเองใน Supabase Dashboard หากจะ deploy environment ใหม่ เพราะไม่มีอยู่ในไฟล์ repo**

---

## 5. Business Flow ปัจจุบัน (ตาม Logic จริงในซอร์สโค้ด)

```
Customer  ──(สร้าง Drive folder อัตโนมัติ)──▶
   │
   ├──▶ Quotation  [ทางเลือก — ข้ามได้]
   │        │  handleConvertToInvoice()
   │        │  → คัดลอก items/subtotal/vat มาสร้าง Invoice ใหม่
   │        │  → update Quotation.status = 'แปลงเป็น Invoice'
   │        ▼
   └──▶ Invoice   [จุดเริ่มต้นที่ใช้บ่อยกว่า — สร้างตรงจาก Customer ก็ได้]
            │  ระหว่าง handleSave(): ถ้า item มี material_id → deductMaterial() ตัดสต๊อกทันที (ตัดสต๊อก "ตอนออกใบแจ้งหนี้" ไม่ใช่ตอนผลิตหรือส่งของ)
            │
            ├──▶ handleConvertToJO() ──▶ Job Order (ต้องมี invoice_id เสมอ, คัดลอก items เป็น size matrix)
            │                                │
            │                                ▼
            │                          Production (Kanban/Timeline)
            │                          รอมัดจำ → รอออกแบบ → รอทำไฟล์ → สั่งของ → กำลังสกรีน → แพ็คพร้อมส่ง → ส่งงานแล้ว
            │                          (แนบรูป mockup/artwork/reference/QC ได้ทุกขั้น — ไม่มี auto-link กับการเงิน/สต๊อก)
            │
            └──▶ handleConvertToReceipt() ──▶ Receipt (status เริ่มต้น 'รอชำระ' คือ paid=false)
                                                   │  handlePay()
                                                   ▼
                                             paid = true + payment_method
                                             → insertTransaction({ type:'รายรับ' })  ◀── บันทึกรายรับอัตโนมัติจุดเดียวในระบบ

Finance (แยกอิสระ) ── insertTransaction ด้วยมือ (รายรับ/รายจ่าย ไม่ผูก Invoice ก็ได้) ──▶ transactions

TaxDocs / Report / Excel ── อ่านข้อมูลจาก stock_in / invoices / receipts / transactions ── ไม่มีการเขียนข้อมูลใหม่ (ยกเว้นแนบไฟล์ WHT)

Cost (เปรียบเทียบต้นทุน) ── ระบบแยกอิสระ ไม่เชื่อมกับ Job Order/Invoice ใด ๆ
```

**สรุปจุดสำคัญ:**
- **สร้าง Document ใหม่**: Quotation, Invoice (จากศูนย์ หรือจาก Quotation), Job Order (จากศูนย์ หรือจาก Invoice — ต้องมี invoice เสมอ), Receipt (จาก Invoice เท่านั้น), Transaction (manual หรือ auto จาก Receipt), Stock-in (manual)
- **Copy ข้อมูลจาก Document ก่อนหน้า**: Quotation→Invoice (items/subtotal/vat), Invoice→JobOrder (items แปลงเป็น size matrix), Invoice→Receipt (total/customer)
- **Update Status**: Quotation.status→'แปลงเป็น Invoice', Invoice.jo_created→true, JobOrder.status (Kanban/dropdown), Receipt.paid→true
- **ตัดสต๊อก**: เกิดที่ Invoice.handleSave() เท่านั้น ผ่าน `deductMaterial()` — **ใช้งานได้จริงเฉพาะกรณีเพิ่มรายการผ่านปุ่ม "เพิ่มจากสต๊อก" ที่ผูก `material_id`** เพราะ stock_in ไม่เคยอัปเดต materials.qty เลย (ดู section 10)
- **บันทึกรายรับ**: อัตโนมัติเมื่อ Receipt.handlePay() หรือบันทึกมือใน Finance
- **บันทึกต้นทุน**: **ไม่พบระบบบันทึกต้นทุนอัตโนมัติ** — มีแค่บันทึก "รายจ่าย" มือใน Finance (ไม่ผูกกับงาน/วัสดุที่ใช้จริง) และ cost_items ซึ่งเป็นแค่ตารางเทียบราคาซื้อ-ขาย ไม่ใช่ต้นทุนที่เกิดขึ้นจริงต่องาน

---

## 6. Job Order / Production (รายละเอียดเจาะลึกตามที่ขอ)

- **Job Order เก็บข้อมูลอะไรบ้าง**: ลูกค้า, สถานะ, กำหนดส่ง, size matrix (แบบ×ไซส์×จำนวน), ประเภทผ้า/สีเสื้อ/สีสกรีน, หมายเหตุการผลิต, รายละเอียดลาย (ขนาด/ตำแหน่ง/จำนวนสี/เทคนิค/พิเศษ), รูป reference/mockup/artwork หลายรูป, รูป QC งานเสร็จพร้อม label, Google Drive folder ที่ผูกกับลูกค้า
- **Job ผูกกับ Quotation หรือ Invoice อย่างไร**: ผูกกับ **Invoice โดยตรงเท่านั้น** (`invoice_id` เป็น required field ในฟอร์ม) — **ไม่ได้ผูกกับ Quotation โดยตรง** (คอลัมน์ `quotations.job_order_id` มีอยู่แต่ไม่ถูกใช้งานในโค้ดจริง)
- **Production Stage มีอะไรบ้าง**: 7 สถานะตาม Kanban — รอมัดจำ, รอออกแบบ, รอทำไฟล์, สั่งของ, กำลังสกรีน, แพ็คพร้อมส่ง, ส่งงานแล้ว (ลากการ์ดข้ามคอลัมน์ หรือกดปุ่ม ▶ เพื่อไปขั้นถัดไป หรือกดปุ่ม "✅ ส่งงานแล้ว" ข้ามไปจบเลยก็ได้)
- **Status มีอะไรบ้าง**: ตามด้านบน + สถานะ "เลยกำหนด" คำนวณสดจาก `due_date < วันนี้ && status !== 'ส่งงานแล้ว'` (ไม่ใช่ค่าที่ persist ใน DB)
- **Size / Color / Fabric / Printing / Embroidery เก็บแบบไหน**: ทั้งหมดเก็บใน `job_orders.items` (jsonb) — ไม่มีตารางแยกสำหรับ size/variant เป็นแถว ๆ ในระดับ DB, เป็น JSON object ที่ backend ไม่ validate โครงสร้างใด ๆ (validate อยู่ฝั่ง React component เท่านั้น)
- **Artwork / File เก็บตรงไหน**: อัปโหลดไปได้ 2 ทาง — (1) Google Drive (ถ้าลูกค้ามี `drive_folder_id`) ผ่าน `/api/drive/upload`, ได้ URL แบบ `drive.google.com/thumbnail?...`, หรือ (2) Supabase Storage bucket `job-images` (fallback ถ้าไม่มี Drive folder) — URL ที่ได้ถูกเก็บเป็น array ของ string ใน `items.mockup_images` / `items.artwork_images` / `items.reference_images` / `items.finish_photos`
- **สามารถติดตามงานแต่ละขั้นตอนได้หรือยัง**: ติดตามได้ที่ระดับ "สถานะปัจจุบัน" เท่านั้น (Kanban/Timeline/Calendar) — **ไม่มีการเก็บ history ว่าเปลี่ยนสถานะเมื่อไหร่/ใครเปลี่ยน** (ไม่มี audit log หรือ status_history table ใด ๆ ไม่พบคอลัมน์ `updated_by`)

---

## 7. Cost / Finance

| รายการ | มีเก็บหรือไม่ | เก็บที่ตารางไหน |
|---|---|---|
| Revenue (รายรับ) | ✅ มี | `transactions` (type=`รายรับ`) — auto จาก Receipt.handlePay() หรือ manual |
| Estimated Cost (ประมาณการต้นทุนต่องาน) | ❌ ไม่พบ | — |
| Actual Cost (ต้นทุนจริงต่องาน) | ❌ ไม่พบ | — |
| Material Cost ต่องาน | ❌ ไม่พบ (มีแค่ `materials.cost_per_unit` / `stock_in.cost_per_unit` แบบ master data ไม่ผูกกับ job) | — |
| Labor Cost | ❌ ไม่พบระบบติดตามแรงงาน — มีแค่ transaction ประเภท "ค่าแรง" ที่กรอกมือ ไม่ผูกกับงาน/ชั่วโมงทำงาน | `transactions` (category=`ค่าแรง`, manual) |
| Outsource Cost | ❌ ไม่พบ field เฉพาะ — ถ้าจะบันทึกต้องกรอกเป็น transaction รายจ่ายทั่วไป | `transactions` (manual) |
| Expense (รายจ่าย) | ✅ มี | `transactions` (type=`รายจ่าย`) — manual เท่านั้น |
| Gross Profit | ⚠️ คำนวณ ณ ระดับ "ทั้งบริษัทต่อเดือน" เท่านั้น (`SUM(รายรับ) - SUM(รายจ่าย)`) ใน Dashboard/Report — **ไม่มี gross profit ต่อ Job Order/Invoice รายตัว** | คำนวณสดจาก `transactions`, ไม่ persist |

**สรุป**: ระบบการเงินปัจจุบันเป็น **สมุดเงินสดเข้า-ออก (cash ledger) แบบง่าย** ระดับบริษัท ไม่มีการคิดต้นทุนต่องาน (job costing) ไม่มี COGS ที่แท้จริง และ `cost_items` (โมดูลเปรียบเทียบต้นทุน) เป็นเพียงเครื่องมือช่วยตัดสินใจเลือกซัพพลายเออร์ ไม่ได้เชื่อมกับต้นทุนที่เกิดขึ้นจริงในแต่ละ Job Order เลย

---

## 8. Authentication / User / Permission

- **Login ใช้วิธีไหน**: Supabase Auth — `supabase.auth.signInWithPassword({ email, password })` ที่หน้า `/login`
- **User เก็บที่ไหน**: เก็บใน `auth.users` ของ Supabase (ระบบจัดการเอง) — **ไม่พบตาราง `profiles`/`users` ของแอปเอง** ดังนั้นไม่มีที่เก็บชื่อ/role/สิทธิ์ของผู้ใช้แต่ละคน
- **มี Role อะไร**: **ไม่มี** — ไม่พบคอลัมน์ role หรือตาราง role ใด ๆ ในระบบ ชื่อผู้ใช้ที่แสดงบน Topbar (`เจ้าของร้าน` โดย default) เก็บอยู่ใน **`localStorage` ของ browser เท่านั้น** ไม่ได้ผูกกับบัญชี Supabase Auth จริง ใครก็แก้ชื่อที่แสดงได้จากเครื่องตัวเอง
- **Permission ปัจจุบันทำงานระดับไหน**: ทำงานที่ระดับ **Supabase RLS (row-level) เท่านั้น** — ทุกตารางมี policy เดียวกันหมดคือ `for all to authenticated using (true) with check (true)` แปลว่า **ผู้ใช้ที่ login แล้วคนไหนก็ได้ มีสิทธิ์ CRUD ได้ทุกตาราง ทุกแถว แบบไม่จำกัด** ไม่มีการแยกสิทธิ์อ่าน/เขียน ไม่มีการจำกัดเฉพาะเจ้าของข้อมูล
- **Page ไหนถูกจำกัดสิทธิ์แล้วบ้าง**: **ไม่มีหน้าไหนถูกจำกัดสิทธิ์ในระดับ route เลย** — `middleware.ts` เป็น no-op (`matcher: []`) และไม่พบการเช็ก session/redirect ในหน้าใด ๆ ของ `(dashboard)` group เลย (ไม่มี `getSession()`/`onAuthStateChange` นอกไฟล์ login) ผลคือถ้าเข้า URL เช่น `/dashboard` ตรง ๆ โดยไม่ login หน้าจะ**โหลด UI shell ขึ้นมาได้** แต่ query ข้อมูลจะว่างเปล่า/error เพราะโดน RLS บล็อกที่ชั้นข้อมูล (ไม่ใช่ redirect ไป login อย่างที่ควรจะเป็น)

---

## 9. Supabase

- **Tables**: 11 ตาราง — `customers, suppliers, materials, stock_in, job_orders, quotations, invoices, receipts, transactions, cost_items, settings`
- **Views**: ไม่พบ
- **Functions**: ไม่พบ (ใช้แค่ `gen_random_uuid()` built-in)
- **Triggers**: ไม่พบ
- **RLS Policies**: มี — เปิด RLS ทุกตาราง, ทุกตารางมี policy เดียว `auth_all_<table>` อนุญาต authenticated ทุกคนทำทุกอย่าง (`using(true) with check(true)`) ไม่มี policy แยกสำหรับ anon/role อื่น
- **Storage Buckets**: อ้างอิงในโค้ด 3 bucket — `job-images`, `stock-images`, `wht-files` (**ไม่มีไฟล์ SQL/config สร้าง bucket หรือกำหนด policy เหล่านี้ใน repo — ต้องสร้างเองใน Dashboard**)
- **Edge Functions**: ไม่พบ (ไม่มีโฟลเดอร์ `supabase/functions`)

---

## 10. ปัญหา Architecture ปัจจุบัน (วิเคราะห์จาก Source Code — ยังไม่แก้)

1. **ไม่มีการป้องกัน Route/Page เลย** — `middleware.ts` เป็น no-op, ไม่มี auth guard ในหน้าใด ๆ การป้องกันมีแค่ชั้น RLS ซึ่งทำให้ UI โหลดได้แต่ข้อมูลว่าง แทนที่จะ redirect ไป login (Security/UX risk)
2. **ไม่มีระบบ Role/Permission** — RLS policy เดียวให้สิทธิ์ authenticated user ทุกคนเป็น "admin เต็มรูปแบบ" ทุกตาราง ถ้าในอนาคตมีพนักงานหลายคน ทุกคนจะแก้/ลบข้อมูลของกันและกันได้หมด ไม่มีการแยกสิทธิ์ตามหน้าที่
3. **Credential hardcode ในซอร์สโค้ด** — `lib/supabase.js` มี Supabase URL + anon key เป็นค่า fallback ฝังในโค้ด และ `scripts/add-supplier-to-transactions.mjs` ก็ hardcode ซ้ำอีกชุด (แม้เป็น anon/publishable key ความเสี่ยงต่ำกว่า service key แต่เป็น practice ที่ไม่ดี ทำให้หมุนเวียนกุญแจยาก)
4. **Business logic ทั้งหมดอยู่ฝั่ง Browser** — ไม่มี Server Actions/API layer สำหรับข้อมูลธุรกิจ (มีแค่ Google Drive) การคำนวณ VAT/WHT/มัดจำ, การ generate running number, การเปลี่ยนสถานะเอกสาร — ทำในฝั่ง client component ทั้งหมด ผู้ใช้ที่เปิด DevTools + login ได้ สามารถแก้ไข payload ก่อนส่งได้อย่างอิสระ
5. **Running number มี race condition** — ทุกเลขที่ (`JO-`, `QT-`, `INV-`, ฯลฯ) คำนวณจาก `MAX(ที่โหลดมาใน browser ตอนนั้น)+1` ถ้าพนักงาน 2 คนสร้างเอกสารพร้อมกันมีโอกาสชนกัน (ป้องกันได้แค่ระดับ `UNIQUE` constraint ทำให้ insert ที่ 2 fail เฉย ๆ ไม่มี retry)
6. **โมดูล Stock/Material แยกขาดจากความเป็นจริง** — ตาราง `materials` ไม่มีฟอร์ม insert/update ในแอปเลย (ปุ่ม "+ เพิ่มรายการ" ในหน้า Stock ไม่มี handler); `stock_in` ไม่เคยส่ง `material_id` จริง (hardcode เป็น `null`) จึงไม่เคยอัปเดตยอดคงเหลือใน `materials`; ฟังก์ชัน `deductMaterial()` ถูกเรียกเฉพาะตอนสร้าง Invoice และต้องเพิ่ม item ผ่านปุ่ม "เพิ่มจากสต๊อก" เท่านั้น — โดยรวม **สต๊อกที่แสดงในระบบไม่ใช่สต๊อกจริงที่อัปเดตต่อเนื่อง**
7. **ไม่มี Job-level Costing** — `cost_items` (เปรียบเทียบราคา) และ `transactions` (รายรับ-รายจ่าย) ไม่เชื่อมกับ `job_orders` เลย ทำให้คำนวณกำไรต่องาน/ต่อออเดอร์จริงไม่ได้ มีแต่กำไรรวมทั้งบริษัทต่อเดือน
8. **Schema Drift / Migration ไม่ครบ** — คอลัมน์ `transactions.supplier_id` ถูกเพิ่มผ่านสคริปต์เฉพาะกิจที่ไม่อยู่ใน `migration_v*.sql`ใด ๆ, มีคอมเมนต์ในโค้ด/SQL ที่ไม่ตรงกับพฤติกรรมจริง (เช่น receipts code prefix, quotation status name) — ไฟล์ migration ที่มีอยู่ **ไม่ใช่ประวัติ schema ที่สมบูรณ์**
9. **Component ใหญ่เกินไป / Layer ปนกัน** — หน้า page.jsx แต่ละหน้า (โดยเฉพาะ `joborder` ~84KB/2,500+ บรรทัด, `invoice` ~52KB, `quotation` ~43KB, `receipt` ~32KB) รวม data-fetching + business logic + form state + เอกสารพิมพ์ + export ไว้ในไฟล์เดียว ทำให้ทดสอบ/แก้ไข/reuse ยาก และ business logic (เช่น แปลงจำนวนเงินเป็นคำอ่านไทย, คำนวณ VAT) ถูก **copy ซ้ำแยกกันในหลายหน้า** แทนที่จะรวมเป็นฟังก์ชันกลาง
10. **คอลัมน์/ความสัมพันธ์ที่ไม่ได้ใช้แต่ยังอยู่** — `quotations.job_order_id`, `receipts.job_order_id`, `transactions.job_order_id` ทั้งหมดไม่ถูกใช้ในโค้ดจริง (ความสัมพันธ์จริงคือผ่าน `invoice_id` แทน) เพิ่มความสับสนตอนอ่าน schema
11. **ข้อมูลซ้ำซ้อนเสี่ยงไม่ sync** — `job_orders.design_detail`/`reference_url` (top-level column) กับ `items.design_detail`/`items.reference_images` (ใน jsonb) เก็บข้อมูลคล้ายกันคนละที่
12. **Error handling แบบเงียบ** — การอัปโหลดไฟล์ไป Google Drive/Supabase Storage หลายจุดใช้ `try/catch` แล้ว `console.warn` เฉยๆ ถ้าอัปโหลดไม่สำเร็จ ผู้ใช้จะไม่เห็น error และเอกสารจะถูกบันทึกโดยไม่มีไฟล์แนบโดยไม่รู้ตัว
13. **ไม่มี automated test / CI** — ไม่พบไฟล์ test หรือ CI config ใด ๆ ในโปรเจกต์ business logic การเงิน (VAT/WHT/มัดจำ) จึงไม่มี safety net เลย

---

## 11. สิ่งที่ยังเป็น Mock / Dummy / UI-only

| หน้า/Feature | สถานะ |
|---|---|
| Dashboard, Customers, Quotation, Invoice, Job Order, Production, Supplier, Finance, Stock-in | ✅ ข้อมูลจริงจาก Supabase ทั้งหมด (CRUD จริง) |
| Receipt | ✅ ข้อมูลจริง — การยืนยันรับเงินสร้าง transaction จริง |
| TaxDocs, Report, Excel | ✅ ข้อมูลจริง แต่เป็น read-only/aggregation (ไม่มีการเขียนข้อมูลใหม่ ยกเว้นแนบไฟล์ WHT) |
| Cost (เปรียบเทียบต้นทุน) | ✅ ข้อมูลจริง (CRUD จริงบน `cost_items`) แต่ **แยกขาดจากระบบอื่น** ไม่ใช่ mock แต่เป็นฟีเจอร์ที่ยังไม่เชื่อมกับส่วนอื่น |
| **Stock (สต๊อกวัตถุดิบ) — ปุ่ม "+ เพิ่มรายการ"** | ❌ **UI อย่างเดียว ไม่มี backend** — ปุ่มไม่มี `onClick` handler, และไม่มีฟังก์ชัน insert/update material ใน `lib/db.js` เลย |
| Stock qty คงเหลือที่แสดง | ⚠️ เป็นข้อมูลจริงจากตาราง `materials` แต่ **ไม่ถูกอัปเดตแบบ real-time จากการรับเข้า/ตัดออกจริง** (ดู section 10 ข้อ 6) จึงเชื่อถือได้จำกัดในทางปฏิบัติ |
| Login | ✅ เรียก Supabase Auth จริง แต่ **ผลลัพธ์การ login ไม่ถูกใช้บังคับสิทธิ์การเข้าถึงหน้าใด ๆ ต่อ** (ดู section 8) |
| ชื่อผู้ใช้ที่ Topbar | ❌ เป็นค่า mock ที่เก็บใน `localStorage` ของเบราว์เซอร์ ไม่ผูกกับบัญชีผู้ใช้จริงใน Supabase Auth |

ไม่พบหน้าใดที่ใช้ hardcoded/dummy data สำหรับตารางหลักของหน้านั้น ๆ — ปัญหาหลักคือ **ฟีเจอร์ที่มี UI ครบแต่ backend ไม่สมบูรณ์ (Stock)** และ **ฟีเจอร์ที่เชื่อมกันไม่ครบ** มากกว่าเป็นข้อมูลปลอม

---

## 12. สรุป Architecture Overview + Flow Diagram

### ภาพรวมสำหรับ Developer/AI ที่จะอ่านต่อ

CSCREEN ปัจจุบันเป็น **Next.js App Router โปรเจกต์เดียวจบ (monolith front-end)** ที่ต่อกับ **Supabase (Postgres + Auth + Storage) โดยตรงจากฝั่ง browser** แทบทั้งหมด ไม่มี backend service แยก ไม่มี API layer สำหรับ business logic (มีแค่ Google Drive integration ที่มี API route) ทุกหน้าในกลุ่ม `(dashboard)` เป็น client component ที่โหลดข้อมูล, จัดการฟอร์ม, คำนวณเงิน, และ render เอกสารสำหรับพิมพ์ ไว้ในไฟล์เดียวกันทั้งหมด — ระบบเน้นความเร็วในการสร้างฟีเจอร์ (rapid prototyping) มากกว่าการแยกชั้นสถาปัตยกรรม จึงเหมาะกับร้านขนาดเล็ก-กลางที่มีผู้ใช้ไม่กี่คนและไว้ใจกันสูง แต่ **ยังไม่มี multi-user permission, ไม่มี job-level costing, และ stock module ยังไม่เชื่อมกับความเป็นจริง** — สามจุดนี้คือช่องว่างสำคัญที่สุดถ้าจะขยายทีมหรือขยายสเกลธุรกิจ

### Flow Diagram จริงตามระบบ (ไม่ใช่ flow ที่ควรจะเป็น)

```
Customer
   │  (auto-create Google Drive folder)
   ▼
Quotation ──(optional, ข้ามได้)──▶ [convert] ──▶ Invoice
   │                                                │
   │                                    (ตัดสต๊อก ถ้า item ผูก material_id)
   │                                                │
   │                              ┌─────────────────┼─────────────────┐
   │                              ▼                                   ▼
   │                        [convert]                            [convert]
   │                        Job Order                              Receipt
   │                     (invoice_id required)                (status: รอชำระ)
   │                              │                                   │
   │                              ▼                              handlePay()
   │                     Production (Kanban)                         │
   │              รอมัดจำ→รอออกแบบ→รอทำไฟล์→                          ▼
   │              สั่งของ→กำลังสกรีน→แพ็คพร้อมส่ง→                Transaction
   │                       ส่งงานแล้ว                            (type: รายรับ)
   │              (แนบรูป mockup/artwork/QC ระหว่างทาง)
   │
   └── (ไม่มี "Sales Order" / "QC" / "Delivery" เป็นเอกสารแยก — QC คือรูปแนบใน Job Order, Delivery คือ status "ส่งงานแล้ว")

[แยกอิสระ ไม่อยู่ใน flow หลัก]
Finance ── manual รายรับ/รายจ่าย (ไม่ผูก Invoice ก็ได้) ──▶ transactions
Cost ── เปรียบเทียบราคา supplier ── ไม่เชื่อมกับ Job Order
TaxDocs / Report / Excel ── อ่าน+สรุป+export เท่านั้น
```

### ข้อแตกต่างจาก Flow มาตรฐานที่มักคาดไว้
- ไม่มีเอกสาร "Sales Order" แยกจาก Invoice
- ไม่มีขั้นตอน QC เป็นเอกสาร/สถานะแยก — เป็นแค่รูปแนบใน Job Order
- ไม่มีสถานะ/เอกสาร "Delivery" แยก — คือสถานะสุดท้ายของ Job Order (`ส่งงานแล้ว`)
- Job Order ผูกกับ **Invoice ไม่ใช่ Quotation** โดยตรง
- Receipt สร้างจาก Invoice ได้ทันที **ไม่จำเป็นต้องรอ Job Order เสร็จ** (Receipt กับ Job Order เป็นสาขาคู่ขนานจาก Invoice ไม่ใช่ sequential)
