-- Rollback สำหรับ migration_v22.sql — DROP Trigger + Function เท่านั้น ไม่แตะข้อมูลใด ๆ
-- (นี่คือไฟล์เดียวกับที่ Stage 7/Post-Cutover จะใช้จริงตอน Cutover สมบูรณ์แล้ว — ไม่ต้องเขียนซ้ำใหม่ตอนนั้น)
drop trigger if exists trg_sync_legacy_status_to_v2 on job_orders;
drop function if exists sync_legacy_status_to_v2();
