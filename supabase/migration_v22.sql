-- ============================================================
-- CSCREEN Migration v22 — Phase 1B Legacy Status Compatibility Trigger (Stage 4)
-- อ้างอิง: CSCREEN-Implementation-Spec-Phase1A-1B.md (Rev.2/FROZEN) 1B-9 (013_create_status_compat_trigger.sql)
--          แก้จุดที่ 1 ของรอบตรวจ Implementation Spec — ใช้ Mapping เดียวกับ migration_v21.sql เป๊ะ
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run (รันหลัง migration_v21.sql เสมอ)
-- ขึ้นกับ: migration_v14.sql (คอลัมน์ 4-status), migration_v17.sql (job_status_history), migration_v21.sql (Backfill)
-- ผลกระทบต่อระบบเดิม:
--   - หน้า Job Order เดิมยังแก้ `status` ได้ตามปกติทุกประการ ไม่มี error ใหม่ ไม่มีขั้นตอนเพิ่ม
--   - ผลข้างเคียงเดียว: ทุกครั้งที่ `status` เดิมถูกแก้ (UPDATE จริง ไม่ใช่แค่ save ค่าเดิมซ้ำ) จะมีการอัปเดต
--     job_status/artwork_status/production_status ใหม่ให้ตรงกัน + บันทึก job_status_history ให้อัตโนมัติ
--     — ผู้ใช้หน้าเดิมจะไม่เห็นความต่างใด ๆ เลย (คอลัมน์ใหม่ไม่แสดงในหน้าเดิม)
--
-- **วงจรชีวิตของ Trigger นี้ (สำคัญ — ตามที่ Spec กำชับ)**: เป็น Temporary เฉพาะช่วง Parallel Run เท่านั้น
-- ต้อง DROP ทิ้งทันทีที่หน้า Job Order เดิมเลิกใช้งาน/เป็น read-only แล้ว (Stage 7 — Post-Cutover Cleanup)
-- ห้ามปล่อยให้อยู่ถาวร เพราะจะบดบัง logic การเปลี่ยนสถานะที่ควรมาจาก updateJobStatus() Server Action ใน V2
--
-- ทิศทาง Sync เป็นทางเดียวเท่านั้น: Legacy (status) → V2 (4-status) — ไม่ sync ย้อนกลับ
-- (BEFORE UPDATE OF status เท่านั้น ไม่ trigger เมื่อ 4-status ใหม่ถูกแก้จากฝั่ง V2)
--
-- Rollback: ดู rollback_v22.sql (เป็นไฟล์เดียวกับที่ Stage 7/Post-Cutover จะใช้จริงตอน Cutover ค่อยรันจริง)
-- ============================================================

create or replace function sync_legacy_status_to_v2()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status then
    -- ใช้ Mapping เดียวกับ migration_v21.sql เป๊ะ (ดู Architecture Rev.4 section 19)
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
end;
$$;

comment on function sync_legacy_status_to_v2() is
  'Phase 1B Stage 4 (FROZEN Spec, Rev.2 แก้จุดที่ 1): Temporary Compatibility Trigger เฉพาะช่วง Parallel Run — sync ทิศทางเดียว Legacy status → 4-status ใหม่ (job_status/artwork_status/production_status เท่านั้น ไม่รวม payment_status — ดูเหตุผลใน migration_v21.sql) DROP ทิ้งที่ Stage 7 Post-Cutover ห้ามปล่อยถาวร';

drop trigger if exists trg_sync_legacy_status_to_v2 on job_orders;
create trigger trg_sync_legacy_status_to_v2
  before update of status on job_orders
  for each row execute function sync_legacy_status_to_v2();

revoke all on function sync_legacy_status_to_v2() from public;
-- หมายเหตุ: ไม่ต้อง grant execute ให้ใครเลย เพราะฟังก์ชันนี้ถูกเรียกโดย Trigger เท่านั้น ไม่มีใครเรียกตรงได้/ควรเรียกตรง
