# C-SCREEN Unified Inbox & Sales Management — แผนก่อนพัฒนา (Pre-Development Plan)

**สถานะเอกสาร:** 📋 แผนเท่านั้น — **ยังไม่มีการแก้ไขโค้ดใด ๆ** ตามคำสั่ง "อย่าเพิ่งแก้ไขโค้ด ให้แสดงแผนและรอฉันอนุมัติก่อนเริ่มพัฒนา"
**จัดทำ:** 16 ต.ค. 2569 จากการอ่าน source code จริงใน `C:\Projects\cscreen`, เอกสาร `docs/` ที่มีอยู่แล้วในโปรเจกต์ (AS-IS/TOBE-V2 Architecture, Usability Audit, Workflow Implementation Report), ผลตรวจ Production DB จริงที่ยืนยันร่วมกันไว้ก่อนหน้านี้ (migration v10,v12–v31 + RLS + RPC ครบ), และการค้นเว็บเพื่อยืนยันข้อมูล LINE OA / Facebook Messenger / TikTok ปัจจุบัน (ไม่เดา)

---

## ⚠️ สิ่งสำคัญที่ต้องแจ้งก่อนเข้าเนื้อหา

1. **"การปรับ Job Order ให้เป็นอิสระจาก Invoice" ที่เคยพูดถึงไว้ก่อนหน้านี้ ไม่ใช่งานใหม่ที่ต้องเริ่มคิดแยก** — มันคือเอกสาร `docs/TOBE-V2-ARCHITECTURE.md` (Rev.4, **FROZEN** — อนุมัติแล้ว) ที่มีอยู่ในโปรเจกต์อยู่แล้ว และ **Phase 1A–1D ของเอกสารนั้นถูก deploy ขึ้น Production ไปแล้วตั้งแต่ 23 ก.ย. 2569** (ยืนยันจาก RPC `confirm_quotation_to_job`, `create_job_from_invoice`, `update_job_workflow`, `create_invoice_receipt`, `settle_receipt`, `receive_material` ที่ตรงกับชื่อฟังก์ชันในเอกสาร Rev.4 ทุกตัว) ดังนั้น **Unified Inbox ควรต่อยอดบนโครงสร้างใหม่นี้ (4-status model, `payments` ledger, `job_order_items`) ไม่ใช่ตารางเก่า**
2. **มีจุดที่ "ชน" กับสิ่งที่ตกลงไว้แล้วใน TOBE-V2 Rev.4 FROZEN** — เอกสารนั้นมี Appendix ระบุชัดว่า **"ยืนยันว่าไม่ทำใน V2": CRM Pipeline ใหญ่, Auto Social Posting** แต่ Unified Inbox brief ขอ "Sales Pipeline Tracking" และเชื่อมหลายช่องทางโซเชียล — ในแผนนี้จะออกแบบให้เป็น **"ตัวติดตามแชท→ขาย" แบบเจาะจง ไม่ใช่ CRM Pipeline ทั่วไป** เพื่อไม่ขัดกับมติเดิม แต่ขอให้คุณรับทราบและยืนยันอีกครั้งว่าต้องการขยายมติเดิมจุดนี้
3. แผนนี้ตอบ 9 ข้อตามที่ขอ และจะ**ไม่เริ่ม Branch/โค้ดใด ๆ จนกว่าคุณอนุมัติ**

---

## 1) สรุประบบปัจจุบัน (จาก Source Code จริง)

### 1.1 Stack และโครงสร้าง
Next.js 16.2.6 (App Router) + React 19.2.4 + Supabase (Postgres/Auth/Storage) + Vercel, deploy ที่ `cscreen.vercel.app` ปัจจุบันมี 16+ หน้าหลักใน `(dashboard)` group: Dashboard, Customer, Quotation, Invoice, Receipt, Job Order, Production, Stock, Stock-in, Supplier, Finance, TaxDocs, Report, Cost, Excel

### 1.2 สถานะจริงหลัง Deploy 23 ก.ย. 2569 (ยืนยันจาก DB diagnostic ที่ตรวจร่วมกันไว้)

| ส่วน | สถานะ |
|---|---|
| Migration v10, v12–v31 | ✅ Live บน Production ทั้งหมด |
| RLS (`active_account_required`) | ✅ เปิดใช้งานทุกตารางหลัก + ตาราง workflow ใหม่ |
| RPC Service Layer | ✅ ครบ: `next_number`, `confirm_quotation_to_job`, `create_job_from_invoice`, `update_job_workflow`, `replace_job_items`, `create_invoice_receipt`, `settle_receipt`, `receive_material`, `move_job_material`, `link_job_invoice`, `promote_legacy_job`, `list_job_assignees` |
| 4-Status Model (Job/Payment/Artwork/Production) | ✅ Live (ตาม TOBE-V2 Phase 1B–1D) |
| `payments` ledger แยกจาก `receipts` | ✅ Live |
| `job_order_items` / `job_order_variants` | ✅ Live (Legacy job เก่าที่ migrate ไม่ครบ ยังอ่านจาก `items` jsonb เดิมได้ตามที่ออกแบบไว้ — "Legacy Snapshot") |
| Owner accounts | ✅ `multifunction789@gmail.com`, `csscreen6395@gmail.com` (สะกดตัว s คู่) |
| `naeseek16@gmail.com` | ⚠️ ยัง `is_active=false` — ค้างมาจากรอบก่อน ยังไม่ได้รับคำยืนยันว่าต้องเปิดใช้หรือไม่ |

### 1.3 สิ่งที่ยังค้างตามบันทึกของ GPT เอง (`WORKFLOW-IMPLEMENTATION-2026-09-23.md`)
ยังไม่ทดสอบผู้ใช้หลายคนพร้อมกันจริง, ยังไม่ทดสอบทุก Role ผ่านหน้าเว็บครบวงจร, QC checklist แบบ structured ยังไม่มี (ยังเป็นแค่รูปแนบ), ไม่มี partial delivery, Job Costing ยังไม่ครบ (มีโครง `job_costs` แต่ UI/flow ยังไม่เต็ม), Stock opening balance ยังไม่ยืนยันว่าตรงของจริง, **LINE OA / Facebook ยังไม่ได้เชื่อมต่อเลย ณ จุดนี้ — เป็น Module ใหม่ล้วน ๆ**

### 1.4 โครงสร้างที่ "ไม่มีเลย" ซึ่งเกี่ยวกับ Unified Inbox โดยตรง
- ไม่มีตาราง `conversations`/`messages` ใด ๆ
- ไม่มี Webhook endpoint ใด ๆ ในระบบ (มีแค่ 3 API Route สำหรับ Google Drive)
- ไม่มีการเชื่อม LINE OA / Facebook / TikTok ในโค้ดปัจจุบันแม้แต่จุดเดียว (มีแค่ `lib/docUtils.js` ที่ทำ "share link" ไปเปิด LINE/FB แบบ manual เท่านั้น ไม่ใช่ chat integration)
- ไม่มี Server-side webhook handler, ไม่มี background job/queue, ไม่มี cron ใด ๆ ในโปรเจกต์

---

## 2) Gap Analysis — เทียบ Requirement กับของที่มีอยู่

| Requirement จาก Brief | มีอยู่แล้ว? | รายละเอียด |
|---|---|---|
| 1. ติดตามแชทไม่ตกหล่น (ทุกช่องทาง) | ❌ ไม่มีเลย | ต้องสร้างใหม่ทั้งหมด (conversations/messages + webhook) |
| 2. ออกใบเสนอราคา/แจ้งหนี้/เสร็จจากหน้าแชท | 🟡 บางส่วน | Quotation/Invoice/Receipt module มีอยู่ครบและมี RPC พร้อมแล้ว (`confirm_quotation_to_job`, `create_invoice_receipt`) **แค่ยังไม่มีทางเรียกจากหน้าแชท** — งานที่ต้องทำคือ "เรียกของเดิมจาก UI ใหม่" ไม่ใช่สร้างระบบเอกสารใหม่ |
| 3. Next Action ต่อแชท | 🟡 ใกล้เคียง | `job_orders.next_action` มีอยู่แล้วในระดับ "งาน" (Phase 1C) แต่ไม่มีแนวคิด "Next Action ของแชท" (เช่น "รอลูกค้าตอบ", "รอโอนเงิน") — ต้องเพิ่มแนวคิดใหม่ผูกกับ conversation ไม่ใช่ job |
| 4. ปิดการขาย (quotation→payment ครบวงจรจากแชท) | 🟡 ส่วนประกอบมีครบ | RPC การเงิน/งานมีครบจาก TOBE-V2 แล้ว เหลือแค่ "ร้อยเป็น UI เดียวจากแชท" |
| 5. เชื่อม LINE OA | ❌ ไม่มี | Messaging API เปิดให้ใช้งานได้จริงและไม่มีค่าใช้จ่ายเพิ่มถ้าอยู่ในโควตา (ดูข้อ 9) — ทำได้เลยในเฟสแรก |
| 6. เชื่อม Facebook Messenger | ❌ ไม่มี | ทำได้ แต่ต้องผ่าน App Review/Business Verification ถ้าจะให้คนอื่นนอกทีมใช้ (ดูข้อ 5) |
| 7. เชื่อม TikTok | ❌ ไม่มี | **ความเสี่ยงสูง/ไม่แนะนำในเฟสแรก** — ต้องสมัคร TikTok for Developers, ผ่าน Review ที่ไม่มี SLA เวลาแน่นอน และข้อมูลไม่ยืนยันว่าธุรกิจเล็กจะได้สิทธิ์เข้าถึงจริง (ดูข้อ 5 รายละเอียด) |
| 8. CRM/ข้อมูลลูกค้ารวมช่องทาง | 🟡 ส่วนประกอบมีครบ | ตาราง `customers` มีอยู่แล้ว แค่ไม่มี "customer_channel_links" ผูกแชทแต่ละช่องทางเข้าลูกค้าเดิม |
| 9. Sales Pipeline Tracking | ⚠️ ชนกับมติเดิม | ดูหมายเหตุหัวเอกสาร — ต้องออกแบบแบบเจาะจง ไม่ใช่ CRM Pipeline เต็มรูปแบบ |
| 10. Dashboard รวม | 🟡 มี Dashboard เดิม | ต้องเพิ่ม widget แชทที่ต้องตอบ/Next Action ของแชท เข้าไปในหน้าเดิม |
| AI Assistant (future) | ❌ ไม่มี | ไม่อยู่ใน scope เฟสนี้ตามที่ brief ระบุว่าเป็นอนาคต |

**สรุป:** งาน "ฝั่งเอกสาร/การเงิน/งานผลิต" ไม่ต้องสร้างใหม่ — ของเดิม (TOBE-V2 Phase 1A-1D ที่ deploy แล้ว) รองรับพอแล้ว งานที่ต้องสร้างจริง ๆ คือ **(ก) ชั้นรับ-ส่งแชท (conversations/messages/webhook) และ (ข) หน้า UI กล่องแชทที่เรียกใช้ RPC เดิมซ้ำ** ซึ่งลดความเสี่ยงของโปรเจกต์ได้มากเพราะไม่ต้องแก้ตรรกะการเงิน/งานที่ทดสอบไปแล้ว

---

## 3) Architecture Diagram

```mermaid
flowchart TB
    subgraph External["ช่องทางภายนอก"]
        LINE["LINE OA\n(Messaging API)"]
        FB["Facebook Messenger\n(Graph API)"]
        TT["TikTok\n(Business Messaging API)\n— ชะลอไว้ก่อน"]
    end

    subgraph Webhook["ชั้นรับ Webhook (ใหม่)"]
        WH["/api/webhooks/line\n/api/webhooks/messenger\n(Next.js API Route)"]
    end

    subgraph DB["Supabase (เดิม + ใหม่)"]
        CH[("channel_accounts\n(ใหม่)")]
        CONV[("conversations\n(ใหม่)")]
        MSG[("messages\n(ใหม่)")]
        LINK[("customer_channel_links\n(ใหม่)")]
        CUST[("customers\n(เดิม)")]
        QT[("quotations\n(เดิม)")]
        INV[("invoices\n(เดิม)")]
        PAY[("payments\n(เดิม — Phase1D)")]
        JO[("job_orders\n(เดิม — Phase1B/1C)")]
    end

    subgraph UI["Unified Inbox UI (ใหม่)"]
        INBOX["/inbox\nรายชื่อแชท | หน้าสนทนา | แผง CRM+Action"]
    end

    subgraph Existing["RPC/Service เดิม (ใช้ซ้ำ ไม่แก้)"]
        RPC1["confirm_quotation_to_job()"]
        RPC2["create_invoice_receipt() / settle_receipt()"]
        RPC3["update_job_workflow()"]
    end

    LINE -- webhook event --> WH
    FB -- webhook event --> WH
    WH -- insert --> MSG
    WH -- upsert --> CONV
    CONV --> LINK --> CUST
    MSG --> CONV
    INBOX -- read/subscribe realtime --> CONV & MSG
    INBOX -- "ปุ่ม: สร้างใบเสนอราคา/แจ้งหนี้/รับเงิน" --> RPC1 & RPC2 & RPC3
    RPC1 --> JO
    RPC2 --> PAY
    RPC3 --> JO
    INBOX -- ส่งข้อความกลับ --> WH -- call Send API --> LINE & FB
```

**หลักการออกแบบ:** ชั้นแชทเป็น "ของใหม่ทั้งหมด" แต่ไม่แก้ตรรกะการเงิน/งานเดิมแม้แต่จุดเดียว — ปุ่ม Smart Action ในหน้าแชทเป็นแค่ "ตัวเรียก" RPC ที่มีอยู่แล้วและผ่านการทดสอบแล้ว (ตาม `WORKFLOW-IMPLEMENTATION-2026-09-23.md`)

---

## 4) Database Schema (ตารางใหม่ + ความสัมพันธ์กับของเดิม)

### ตารางใหม่

**`channel_accounts`** — บัญชีช่องทางที่ร้านเชื่อมไว้ (1 ร้านอาจมีหลาย LINE OA/เพจ FB)
```
id, channel_type ('line' | 'messenger' | 'tiktok'),
display_name, external_account_id (LINE Channel ID / FB Page ID),
access_token_encrypted, webhook_secret, is_active, created_at
```

**`conversations`** — 1 แถว = 1 เธรดแชทกับคนคนหนึ่งในช่องทางหนึ่ง
```
id, channel_account_id FK→channel_accounts,
external_user_id (LINE userId / FB PSID),
customer_id FK→customers (nullable — ยังไม่ผูกลูกค้าเดิมก็ได้),
display_name, avatar_url,
last_message_at, last_message_preview,
unread_count, conversation_next_action (text, nullable),  -- Next Action ของ "แชท" ไม่ใช่ของ "งาน"
status ('open' | 'pending' | 'done'),
created_at, updated_at
```

**`messages`**
```
id, conversation_id FK→conversations,
direction ('in' | 'out'),
sender_type ('customer' | 'staff' | 'system'),
sent_by FK→profiles (nullable, เมื่อ staff ส่ง),
content_type ('text' | 'image' | 'file' | 'sticker'),
content_text, content_url,
external_message_id, created_at
```

**`customer_channel_links`** — ผูกหลายแชทเข้าลูกค้าเดิมคนเดียว (ตอบ Requirement #8 CRM รวมช่องทาง)
```
id, customer_id FK→customers, conversation_id FK→conversations UNIQUE, linked_at, linked_by FK→profiles
```

### การเชื่อมกับตารางเดิม (ไม่แก้ schema เดิมแม้แต่คอลัมน์เดียว)
- `conversations.customer_id` → `customers.id` (เดิม) — ทำให้เปิดประวัติ Quotation/Invoice/Job เดิมของลูกค้าจากหน้าแชทได้ทันที
- ปุ่ม "ออกใบเสนอราคา" ในหน้าแชท → เปิดฟอร์ม Quotation เดิม พร้อม pre-fill `customer_id` → เมื่อบันทึกเสร็จ เขียน `messages` 1 แถว (`system`, อ้างอิงเลขที่เอกสาร) กลับเข้า conversation เดียวกัน — **ไม่มีการเพิ่ม FK จาก `quotations`/`invoices`/`job_orders` ไปยัง `conversations` เพราะไม่จำเป็น** (เอกสารอ้างอิง `customer_id` อยู่แล้ว หา conversation ล่าสุดของลูกค้าได้จาก `customer_channel_links`)

---

## 5) API / Webhook Integration Plan (ยืนยันจากการค้นเว็บ ต.ค. 2569 ไม่ใช่การเดา)

### LINE Official Account — แนะนำทำก่อนสุด
- **Messaging API ใช้งานได้ทันที ไม่มีค่าใช้จ่ายแยกจาก OA** — ข้อความ API นับโควตาร่วมกับแพ็กเกจ OA ปกติ reply (ตอบในแชท) ไม่เสียโควตา มีแต่ push/broadcast ที่หักโควตา
- รับข้อความผ่าน **Webhook** (`POST /api/webhooks/line`) → ยืนยัน signature ด้วย Channel Secret → เขียนเข้า `messages`
- ส่งข้อความกลับผ่าน **Reply API** (ใช้ reply token จาก event เดิม ฟรี ไม่กินโควตา) หรือ **Push API** (กินโควตา) ถ้าต้องส่งข้อความทักก่อน
- ต้องใช้: Channel ID, Channel Secret, Channel Access Token (long-lived)

### Facebook Messenger — ทำได้ แต่ต้องเตรียมเรื่องสิทธิ์
- รับข้อความผ่าน **Webhook** (Meta ส่ง event มาที่เพจ/IG ที่เพิ่ม subscription ไว้)
- ต้องตอบกลับภายใน **24 ชั่วโมง** นับจากข้อความล่าสุดของลูกค้า (Standard Messaging Window) — ถ้าจะทักหลัง 24 ชม. ต้องใช้ **Human Agent Tag** (ตอบได้ต่ออีก 7 วัน, ไม่ใช้โปรโมท) หรือ Message Tag ประเภทอื่นตามเงื่อนไขเฉพาะ
- Permission ที่ต้องขอผ่าน Facebook Login for Business: `pages_show_list`, `pages_manage_metadata`, `pages_messaging`, `pages_read_engagement`, `business_management`
- **ถ้าใช้แค่เพจของร้านเอง (ไม่มีคนนอกทีมใช้แอป) อาจไม่ต้องผ่าน App Review เต็มรูปแบบในช่วงแรก** (Standard Access พอ) แต่ถ้าจะให้พนักงานหลายคน login ด้วยบัญชีตัวเอง ต้องทำ Business Verification
- Messenger Platform เองไม่มีค่าใช้จ่ายต่อข้อความ (ต่างจาก WhatsApp Cloud API ที่เสียเงินต่อข้อความ) — จุดนี้ยืนยันจากเอกสาร Graph/Pages API ทั่วไป แต่**ไม่พบยืนยันเฉพาะเจาะจงระดับ Messenger 100% จึงให้ถือเป็นข้อสันนิษฐานที่ควร double-check กับ Meta Business Help อีกครั้งก่อน budget จริง**

### TikTok Business Messaging — แนะนำ "ชะลอ" ไม่ทำในเฟสแรก
- ต้องสมัคร TikTok for Developers + ลงทะเบียนแอป + ผ่าน App Review ที่ **"ไม่มี SLA เวลาการพิจารณา"**
- สิทธิ์เข้าถึงขึ้นกับ scope/ภูมิภาค/ประเภทบัญชี ที่ TikTok ไม่เปิดเกณฑ์ชัดเจนต่อสาธารณะ
- แหล่งข้อมูลที่ตรวจแนะนำว่าธุรกิจเล็กที่ไม่มีทีม dev ควรใช้ **third-party platform ที่มี API อยู่แล้ว** (เช่น respond.io, SleekFlow) แทนการขอสิทธิ์ตรงกับ TikTok เอง ซึ่งขัดกับเป้าหมายที่อยากรวมทุกอย่างไว้ในระบบ CSCREEN เอง
- **สรุป: เข้ากับคำเตือนที่คุณระบุไว้เองในข้อความแรกพอดี — เริ่มที่ LINE+Facebook+Quotation ก่อน ส่วน TikTok ใส่ไว้เป็น Phase ท้าย ๆ หรือตัดออกจาก scope เฟสนี้ไปเลย**

---

## 6) UI Wireframe — หน้า Unified Inbox (`/inbox`)

```
┌─────────────┬──────────────────────────────┬────────────────────────┐
│ รายชื่อแชท   │  หน้าสนทนา                      │  แผงลูกค้า + Smart Action │
│ (คอลัมน์ซ้าย) │  (คอลัมน์กลาง)                   │  (คอลัมน์ขวา)             │
├─────────────┼──────────────────────────────┼────────────────────────┤
│ 🟢ทั้งหมด    │ [LINE] คุณสมชาย                 │ ลูกค้า: สมชาย ใจดี (C-012)│
│ 🔵LINE      │ ──────────────────────────── │ เบอร์: 08x-xxx-xxxx      │
│ 🟣Messenger │ สมชาย: สวัสดีค่ะ สนใจเสื้อโปโล   │ ประวัติ: 3 Job, 2 ค้างชำระ│
│ ⚪ยังไม่ตอบ  │ 10:32                          │                          │
│             │                                │ Next Action (แชทนี้):     │
│ ● คุณสมชาย   │ ร้าน: จำนวนกี่ตัวคะ 10:35        │ [รอลูกค้ายืนยันไซส์ ▾]    │
│   สนใจเสื้อ..│                                │                          │
│   2 นาทีที่แล้ว│ สมชาย: 20 ตัวค่ะ 10:40          │ Smart Action:            │
│             │                                │ [📝 สร้างใบเสนอราคา]      │
│ ○ คุณมาลี    │ [พิมพ์ข้อความ...]        [ส่ง] │ [🧾 สร้างใบแจ้งหนี้]       │
│   รับงานแล้ว │                                │ [💰 บันทึกรับเงิน]        │
│   1 ชม.ที่แล้ว│                                │ [📦 เปิดใบงาน/ดูสถานะ]    │
└─────────────┴──────────────────────────────┴────────────────────────┘
```

- **คอลัมน์ซ้าย:** กรองตามช่องทาง + สถานะ (ทั้งหมด/ยังไม่ตอบ/รอดำเนินการ/เสร็จแล้ว) เรียงตามข้อความล่าสุด
- **คอลัมน์กลาง:** เหมือนแอปแชททั่วไป ข้อความระบบ (เช่น "สร้างใบเสนอราคา QT-0045 แล้ว") แสดงเป็น system bubble กลางจอ
- **คอลัมน์ขวา:** ถ้า `conversation.customer_id` เป็น null จะมีปุ่ม "ผูกกับลูกค้าเดิม / สร้างลูกค้าใหม่" ก่อน ถึงจะเห็นปุ่ม Smart Action อื่น
- **มือถือ:** 3 คอลัมน์ยุบเป็น stack เดียว (รายชื่อ → แตะเข้าไปหน้าสนทนา → ปุ่ม Smart Action ลอยด้านล่างแบบ Bottom Sheet) ให้สอดคล้องกับ Mobile UX ที่ TOBE-V2 กำหนดไว้แล้ว (Bottom Sheet/FAB pattern เดิม)

---

## 7) รายการ API Credentials / สิทธิ์ที่ต้องขอ

| ช่องทาง | ต้องมี | ใครเป็นคนขอ/สมัคร |
|---|---|---|
| LINE OA | Channel ID, Channel Secret, Channel Access Token (ออกจาก LINE Developers Console ผูกกับ LINE OA ที่มีอยู่แล้ว), ยืนยันแพ็กเกจ OA (Free/Basic/Pro ตามปริมาณข้อความที่คาด) | คุณ (เจ้าของ LINE OA) — ผมช่วยตั้งค่า Webhook URL ในคอนโซลได้แต่ต้อง login ด้วยบัญชี LINE OA ของร้านเอง |
| Facebook Messenger | Facebook Developer App, Page Access Token, permission `pages_messaging`/`pages_show_list`/`pages_manage_metadata`/`pages_read_engagement`/`business_management`, Business Manager ของร้าน | คุณ (ต้องเป็นแอดมินเพจ) — สร้างแอปใน Meta for Developers แล้วให้ผมช่วย config ฝั่งโค้ด |
| TikTok | ชะลอไว้ (ไม่ต้องขออะไรในเฟสนี้) | — |
| ภายในระบบ | `channel_accounts.webhook_secret` (gen เอง), ที่เก็บ token ต้องเข้ารหัส ไม่ hardcode ในซอร์ส (แก้ปัญหาเดิมที่ `lib/supabase.js` เคย hardcode fallback key ไว้ — ปัญหา #3 ใน AS-IS Architecture) | ทีมพัฒนา |

---

## 8) Development Roadmap (จัดลำดับใหม่ ผสานกับ TOBE-V2 ที่มีอยู่)

> หลักการ: **ไม่แก้ของเดิมที่ deploy แล้ว** เพิ่มเป็น Track คู่ขนานกับ TOBE-V2 Phase 2 ที่ยังไม่เริ่ม

| Phase | เนื้อหา | อ้างอิง |
|---|---|---|
| **Inbox-0 (เตรียมทีม/โครงสร้าง)** | ย้าย repo เข้าสู่ workflow Git Branch + Vercel Preview จริง (ปัจจุบัน main ค้างอยู่ commit เก่าก่อน Stage 1 ทั้งที่ของจริงบน Production ใหม่กว่ามาก — ต้อง reconcile ก่อน ไม่งั้น Preview Deployment จะ deploy โค้ดผิดเวอร์ชัน) | ความเสี่ยงที่พบจากการตรวจ git state |
| **Inbox-1 (LINE OA เท่านั้น)** | ตาราง `channel_accounts`/`conversations`/`messages`/`customer_channel_links` + Webhook LINE + หน้า `/inbox` อ่าน-ตอบข้อความได้ (ยังไม่มีปุ่ม Smart Action) | ตรงกับ Requirement #1 (ไม่ตกหล่น) ก่อน |
| **Inbox-2 (Smart Action → เอกสารเดิม)** | ปุ่ม "สร้างใบเสนอราคา/ใบแจ้งหนี้/บันทึกรับเงิน" เรียก RPC เดิมจากหน้าแชท + เขียน system message กลับ + ผูกลูกค้า (`customer_channel_links`) | Requirement #2, #4, #8 |
| **Inbox-3 (Facebook Messenger)** | เพิ่มช่องทางที่ 2 บน webhook/UI เดิม (โครงสร้างรองรับหลายช่องทางตั้งแต่ Inbox-1 แล้ว) | Requirement #6 |
| **Inbox-4 (Next Action ของแชท + Dashboard widget)** | `conversations.conversation_next_action`, การ์ด "แชทที่ต้องตอบวันนี้" บน Dashboard เดิม | Requirement #3, #10 |
| **(คู่ขนาน) TOBE-V2 Phase 2** | Marketing UI เต็มรูป, Customer 360, Dashboard V2 — ตามเอกสารเดิมที่ FROZEN ไว้แล้ว ไม่ชนกับ Track นี้ | เอกสารเดิม |
| **Inbox-5 (อนาคต, ไม่ใช่เฟสนี้)** | TikTok, AI Assistant, Sales Pipeline analytics เจาะจง (ถ้าตกลงขยายมติ CRM) | ต้องอนุมัติเพิ่มตอนนั้น |

---

## 9) ความเสี่ยง / ข้อจำกัด / ประมาณค่าใช้จ่ายต่อเดือน

### ความเสี่ยง
1. **Git/Vercel ไม่ตรงกับของจริงบน Production** — ถ้าทำ branch ใหม่จาก `main` ตอนนี้จะ branch จากโค้ดที่เก่ากว่า Production มาก ต้อง reconcile (sync branch ให้ตรงกับของจริงก่อน) ไม่งั้น Preview Deployment จะทดสอบบนโค้ดคนละเวอร์ชัน — **ต้องทำเป็นงานแรกสุดก่อนเขียนโค้ดบรรทัดแรกของ Inbox**
2. **Webhook ต้องมี public HTTPS endpoint เสถียร** — ถ้า Vercel deployment ล้มหรือ cold start ช้า อาจพลาดข้อความ (LINE/FB จะ retry จำกัดจำนวนครั้ง) ควรมี log การรับ webhook แยกจาก log ปกติเพื่อ debug ได้
3. **24-ชม. compliance (Facebook)** — ถ้าตอบช้าเกิน 24 ชม.และไม่ได้ใช้ Human Agent Tag ให้ถูกต้อง ข้อความอาจส่งไม่ออก ต้องมี logic แยกจัดการ ไม่ใช่แค่ยิง Send API เฉย ๆ
4. **ข้อมูลอ่อนไหว (Token ช่องทาง)** ต้องเก็บแบบเข้ารหัส/แยก secret ออกจากซอร์ส — จุดนี้เป็นปัญหาเดิมของระบบ (hardcode key) ที่ต้องไม่ทำซ้ำกับ token ใหม่
5. **TikTok อาจไม่ได้รับสิทธิ์เลย** แม้สมัคร — ไม่ควรตั้งเป้าหรือ promise วันที่แน่นอนกับทีมงาน
6. **Sales Pipeline ชนกับมติ FROZEN เดิม** (ดูหมายเหตุหัวเอกสาร) — ต้องตัดสินใจอีกครั้งว่าจะขยาย scope หรือทำแบบจำกัด

### ประมาณค่าใช้จ่ายต่อเดือน (ข้อมูล ต.ค. 2569 จากการค้นเว็บ ควรยืนยันกับผู้ให้บริการอีกครั้งก่อนตัดสินใจจริง)

| รายการ | ประมาณการ |
|---|---|
| LINE OA แพ็กเกจ | ฟรี (300 ข้อความ/เดือน) หากปริมาณน้อย / **Basic ฿1,369.60 รวม VAT** (15,000 ข้อความ, เกินคิด ฿0.10/ข้อความ) / **Pro ฿1,904.60 รวม VAT** (35,000 ข้อความ, เกินคิด ฿0.06/ข้อความ, มี CRM add-on ในตัว) — แนะนำเริ่ม Basic แล้วดูปริมาณจริง |
| Facebook Messenger | **฿0** ค่า Platform เอง (ไม่เหมือน WhatsApp ที่คิดต่อข้อความ) — ต้นทุนจริงคือเวลาทีมทำ Business Verification/App Review ไม่ใช่เงินสด |
| TikTok | ฿0 (ยังไม่ทำ) |
| Hosting เพิ่มเติม (Webhook/Realtime) | คาดว่าอยู่ใน Supabase/Vercel แพ็กเกจปัจจุบันได้ถ้าปริมาณแชทไม่สูงมาก — **ควรตรวจ usage ปัจจุบันเทียบ free/pro tier อีกครั้งก่อนเริ่ม Inbox-1** (ยังไม่ได้ตรวจในแผนนี้) |
| รวมประมาณ (เริ่มต้น LINE Basic + FB ฟรี) | **~฿1,370–1,900/เดือน** ไม่รวมเวลาพัฒนา |

---

## สิ่งที่ต้องให้คุณตัดสินใจก่อนเริ่ม Dev
1. ยืนยันว่าจะ "ขยายมติ FROZEN" เรื่อง CRM Pipeline หรือทำแบบจำกัดเฉพาะ Next Action ต่อแชทตามที่เสนอในข้อ 2 ของหมายเหตุหัวเอกสาร
2. ยืนยันว่าจะชะลอ TikTok ไปก่อนตามคำแนะนำ หรือยืนกรานจะลองสมัครดูเลย (ซึ่งอาจไม่ได้สิทธิ์และใช้เวลารอโดยไม่มีกำหนด)
3. Inbox-0 (sync git ให้ตรง Production จริงก่อน) — อนุมัติให้เริ่มจุดนี้เป็นอันดับแรกหรือไม่ เพราะถ้าไม่ทำ Preview Deployment ของ Inbox-1 จะทดสอบบนโค้ดคนละเวอร์ชันกับที่ใช้งานจริง
4. สถานะ `naeseek16@gmail.com` ที่ยัง disable อยู่ — ต้องเปิดใช้งานหรือไม่ (ค้างมาจากรอบก่อน)

---

### Sources (อ้างอิงข้อมูล API/ราคาที่ค้นเว็บ ต.ค. 2569)
- [LINE Official Account Pricing 2026: Plans by Country](https://linebot.pro/blog/line-official-account-pricing-guide)
- [Messenger Platform Overview — Meta for Developers](https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview)
- [Messenger Platform and IG Messaging API policy — Meta for Developers](https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy)
- [Access to Business Messaging API — TikTok for Business](https://business-api.tiktok.com/portal/docs/access-to-business-messaging-api/v1.3)
- [TikTok Business Messaging API: Access, Limits & Multi-Account DM Management](https://www.salewisely.com/blog/tiktok-business-messaging-api/)
- [Facebook API Pricing: Full Breakdown for 2026 — Blotato](https://www.blotato.com/blog/facebook-api-pricing)
