-- ============================================================
-- CSCREEN Migration v12 — Phase 1A Foundation: document_sequences + next_number()
-- อ้างอิง: CSCREEN-Implementation-Spec-Phase1A-1B.md (Rev.2/FROZEN) — Stage 1
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run
-- ขึ้นกับ: migration_v10.sql (ต้องมีตาราง profiles อยู่ก่อน — v12 rev.2 เช็ก profiles.is_active ภายในฟังก์ชัน)
-- ผลกระทบต่อระบบเดิม: ไม่มี — Running Number แบบเดิม (คำนวณฝั่ง client, MAX()+1) ยังทำงานได้ปกติทุกจุด
--                     เพราะยังไม่มีหน้าไหนถูกแก้ให้เรียก next_number() ใน Stage นี้ (รอ Phase 1B)
-- Rev.2 (fix หลัง Stage 1 approved): เพิ่ม Authorization ภายใน RPC เอง — กัน authenticated user ที่
--   profiles.is_active = false เรียกตรงแล้ว consume running number ทิ้งโดยไม่ได้สร้างเอกสารจริง
-- Rollback: ดู rollback_v12.sql
-- ============================================================

create table if not exists document_sequences (
  doc_type     text not null check (doc_type in ('JOB','PAY','QT','INV','REC')),
  period       text not null check (period ~ '^[0-9]{4}$'),   -- format YYMM เช่น '2609'
  last_number  integer not null default 0,
  primary key (doc_type, period)
);

comment on table document_sequences is
  'Phase 1A: Running number counter แบบ atomic — "JOB" ใช้จริงตั้งแต่ Phase 1B, ที่เหลือจองไว้ให้ Phase ถัดไป (ยังไม่ใช้) — เข้าถึงได้ผ่าน next_number() RPC เท่านั้น ห้าม query/insert ตรงจากที่อื่น';

-- RLS: เปิดใช้แต่ "ไม่สร้าง policy ใด ๆ เลย" = ปิดกั้นทุก role (รวม owner/admin) ที่เข้าผ่าน client โดยตรง
-- การันตีว่าทางเข้าถึงข้อมูลนี้มีทางเดียวคือผ่าน next_number() ซึ่งเป็น SECURITY DEFINER (bypass RLS ของตัวมันเอง)
alter table document_sequences enable row level security;

create or replace function next_number(p_doc_type text, p_period text, p_prefix text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_num       integer;
  v_is_active boolean;
begin
  -- ═══ Authorization ภายใน RPC เอง (Rev.2 เพิ่มใหม่) ═══
  -- next_number() เป็น internal business primitive — GRANT ระดับ Postgres role (authenticated)
  -- บอกได้แค่ "login แล้วหรือยัง" ไม่บอกว่า "ได้รับการ Activate ให้ใช้ Business Data แล้วหรือยัง"
  -- ต้องเช็กเองในนี้ ห้ามพึ่ง Server Action ชั้นเดียว (เช่นเดียวกับหลักการที่ใช้ใน confirm_quotation_to_job())
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select is_active into v_is_active from profiles where id = auth.uid();

  if not found then
    raise exception 'PROFILE_NOT_FOUND' using errcode = '28000';
  end if;

  if v_is_active is not true then
    raise exception 'ACCOUNT_INACTIVE' using errcode = '28000';
  end if;
  -- หมายเหตุ: ตั้งใจไม่จำกัดเฉพาะ owner/admin — role อื่นที่ active (sales ฯลฯ) อาจต้องออกเอกสารได้เองในอนาคต
  -- เงื่อนไขเดียวที่บังคับคือ "ต้อง active" เท่านั้น

  if p_doc_type not in ('JOB','PAY','QT','INV','REC') then
    raise exception 'INVALID_DOC_TYPE: %', p_doc_type using errcode = '22023';
  end if;

  -- ทุก raise exception ข้างบนออกก่อนถึงบรรทัดนี้เสมอ → เรียกไม่ผ่านจะไม่ consume sequence เด็ดขาด
  insert into document_sequences(doc_type, period, last_number)
  values (p_doc_type, p_period, 1)
  on conflict (doc_type, period)
  do update set last_number = document_sequences.last_number + 1
  returning last_number into v_num;

  return p_prefix || '-' || p_period || '-' || lpad(v_num::text, 4, '0');
end;
$$;

comment on function next_number(text, text, text) is
  'Atomic running number generator — กัน race condition ด้วย INSERT...ON CONFLICT...DO UPDATE (row lock ของ Postgres เอง) แทนการคำนวณ MAX()+1 ฝั่ง client แบบเดิม เช็ก auth.uid()/profiles.is_active เองภายในฟังก์ชัน (ไม่พึ่ง Server Action อย่างเดียว)';

-- ── Security: จำกัดสิทธิ์ให้แคบสุดเท่าที่จำเป็น ──
revoke all on function next_number(text, text, text) from public;
grant execute on function next_number(text, text, text) to authenticated;
-- anon เรียกไม่ได้เด็ดขาดที่ระดับ GRANT (ชั้นที่ 1)
-- authenticated ที่ is_active=false เรียกไม่ได้ที่ระดับ Authorization ภายในฟังก์ชันข้างบน (ชั้นที่ 2 — Rev.2 เพิ่มใหม่)
-- หลักการ Architecture: next_number() เป็น internal business primitive — Business-critical flow
-- (เช่น confirm_quotation_to_job() ใน Phase 1B) ควรเป็นคนเรียก next_number() เองภายใน transaction
-- ไม่ควรให้ Client generate running number ตรง ๆ โดยไม่ผ่านการสร้างเอกสารจริง
