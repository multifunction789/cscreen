-- ============================================================
-- CSCREEN Migration v21 — Phase 1B Backfill: job_orders 4-status (Stage 4)
-- อ้างอิง: CSCREEN-Implementation-Spec-Phase1A-1B.md (Rev.2/FROZEN) 1B-8 (012_backfill_job_orders_status.sql)
--          + Mapping ตาราง "Mapping สถานะเดิม → 4-Status ใหม่" ใน CSCREEN-TOBE-V2-ARCHITECTURE.md section 19
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v14.sql เสมอ)
-- ขึ้นกับ: migration_v14.sql (คอลัมน์ 4-status ต้องมีอยู่แล้ว)
-- ผลกระทบต่อระบบเดิม:
--   - UPDATE เฉพาะคอลัมน์ใหม่ 3 คอลัมน์ (job_status/artwork_status/production_status) ของแถวที่มีอยู่แล้วเท่านั้น
--     ไม่แตะคอลัมน์เดิมแม้แต่คอลัมน์เดียว (status เดิม/total/deposit/items ฯลฯ เหมือนเดิม 100%)
--   - หน้า Job Order เดิมยังอ่าน/เขียนแค่ status เดิม ไม่รู้จักคอลัมน์ใหม่ ไม่ได้รับผลกระทบ
--   - หน้า V2 (ที่ยังไม่มีจนกว่าจะถึง Stage 6) จะเริ่มเห็นค่าที่ถูกต้องตรงกับ status เดิม ณ ตอนรัน migration นี้ทันที
--
-- **หมายเหตุสำคัญเรื่อง payment_status — ต้องแจ้งให้ทราบก่อนรัน (ไม่ใช่ Schema ขัดแย้ง แต่เป็นขอบเขตที่ต้องยืนยัน)**:
--   ตาราง Mapping ใน Architecture section 19 ระบุว่า Payment Status ต้อง "คำนวณจากข้อมูล deposit/receipts เดิม
--   แปลงเป็น payments record ... แล้วคำนวณจากผลรวมเทียบ sales_total" — แต่ตาราง `payments` เป็นขอบเขตของ
--   **Phase 1D** (ระบุชัดใน Implementation Spec Rev.2 section "ขอบเขต" บรรทัดที่ 21 ว่าไม่อยู่ใน Phase 1A/1B)
--   ไม่มีอยู่ใน Final Table Schema section 2 ของ Spec ฉบับนี้เลย — migration นี้จึง **ไม่แตะ payment_status**
--   (ปล่อยไว้ตามค่า default 'Unpaid' ที่ migration_v14 ตั้งไว้ให้ทุกแถวอยู่แล้ว) จนกว่า Phase 1D จะสร้างตาราง
--   `payments` และมี migration คำนวณ payment_status จริงตามสูตรใน Architecture — ยืนยันจาก Compatibility Trigger
--   ที่ Spec ออกแบบไว้ (section 2) ด้วยว่า trigger เองก็ sync แค่ 3 คอลัมน์นี้เช่นกัน ไม่แตะ payment_status
--   สอดคล้องกันทั้งสองจุด จึงไม่ใช่การตัดสินใจเดาเอง
--
-- Rollback: ดู rollback_v21.sql
-- ============================================================

update job_orders set
  job_status = case when status = 'ส่งงานแล้ว' then 'Completed' else 'Active' end,
  artwork_status = case status
    when 'รอมัดจำ'  then 'Not Started'
    when 'รอออกแบบ' then 'Designing'
    else 'Approved'
  end,
  production_status = case status
    when 'รอมัดจำ'      then 'Waiting'
    when 'รอออกแบบ'     then 'Waiting'
    when 'รอทำไฟล์'     then 'Preparing'
    when 'สั่งของ'       then 'Preparing'
    when 'กำลังสกรีน'    then 'In Production'
    when 'แพ็คพร้อมส่ง'  then 'Ready to Deliver'
    when 'ส่งงานแล้ว'    then 'Delivered'
    else production_status  -- ค่า status แปลกที่ไม่อยู่ใน 7 ค่ามาตรฐาน (data เพี้ยน) → ไม่เดา คงค่า default เดิมไว้
  end
where status is not null;

comment on column job_orders.job_status is
  'Phase 1B: สถานะภาพรวม — Backfill ครั้งแรกจาก status เดิม (migration_v21), จากนี้ sync อัตโนมัติจาก Legacy ผ่าน Compatibility Trigger (migration_v22) จนกว่าจะ Cutover; auto Active→Completed เมื่อ production_status=Delivered บังคับใน RPC/Server Action ของ Stage ถัดไป ไม่ใช่ trigger';
