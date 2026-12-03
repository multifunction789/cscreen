-- Rollback สำหรับ migration_v12.sql — ปลอดภัย ยังไม่มีจุดใดในแอปเรียกใช้จริง
revoke all on function next_number(text, text, text) from authenticated;
drop function if exists next_number(text, text, text);
drop table if exists document_sequences;
