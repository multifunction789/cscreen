-- Rollback สำหรับ migration_v21.sql — รีเซ็ต 3 คอลัมน์ที่ backfill ไว้กลับเป็นค่า default ของ Stage 2
-- **ข้อควรระวัง**: ใช้ rollback นี้ได้อย่างปลอดภัย "เฉพาะช่วงก่อน Stage 6 (Job Order V2 UI) เปิดใช้งานจริง" เท่านั้น
-- เพราะระหว่างนั้นไม่มีใคร/อะไรอื่นแก้ 3 คอลัมน์นี้ได้นอกจาก migration_v21 กับ Compatibility Trigger (migration_v22)
-- ถ้ารันหลัง Stage 6 ไปแล้วและมีผู้ใช้แก้สถานะผ่านหน้า V2 จริง rollback นี้จะเขียนทับค่าจริงของผู้ใช้ทิ้งด้วย
-- ห้ามใช้ในกรณีนั้น — ให้แจ้งก่อนเสมอ
update job_orders set
  job_status = 'Active',
  artwork_status = 'Not Started',
  production_status = 'Waiting'
where status is not null;
