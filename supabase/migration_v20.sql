-- ============================================================
-- CSCREEN Migration v20 — Phase 1B RPC + Security: confirm_quotation_to_job() (Stage 3)
-- อ้างอิง: CSCREEN-Implementation-Spec-Phase1A-1B.md (Rev.2/FROZEN) section 2 "RPC confirm_quotation_to_job()"
--          + หลักการ 4-Layer Defense-in-Depth เดียวกับ next_number() ใน migration_v12.sql
-- วิธีใช้: เปิด Supabase Dashboard → SQL Editor → วางทั้งหมด → Run
-- ขึ้นกับ: migration_v10 (profiles), migration_v12 (next_number), migration_v14 (job_orders + unique index),
--          migration_v15 (job_order_items), migration_v16 (job_order_variants),
--          migration_v17 (job_status_history), migration_v19 (quotations.brand_id/due_date) — ต้องมีครบทุกไฟล์ก่อน
-- ผลกระทบต่อระบบเดิม: ไม่มี — สร้างฟังก์ชันใหม่ล้วน ๆ ไม่มี UI/Server Action ตัวไหนเรียกใช้ในรอบนี้ (ยังไม่ใช่ Stage 6)
--   หน้า Quotation/Job Order เดิมทั้งหมดยังทำงานเหมือนเดิม 100% ไม่รู้จักฟังก์ชันนี้เลย
-- Rollback: ดู rollback_v20.sql
-- ============================================================

create or replace function confirm_quotation_to_job(p_quotation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp   -- กัน search_path hijacking (บังคับตามหลัก Postgres SECURITY DEFINER)
as $$
declare
  v_profile          profiles%rowtype;
  v_quotation        quotations%rowtype;
  v_existing_job_id  uuid;
  v_job_id           uuid;
  v_code             text;
  v_period           text := to_char(now(), 'YYMM');
  v_item             jsonb;
  v_item_id          uuid;
  v_seq              integer := 0;
  v_size_key         text;
  v_size_val         text;
  v_qty              integer;
begin
  -- ═══ 1) Authorization ภายใน RPC เอง (ห้ามข้าม แม้ Server Action เช็กมาแล้ว) — ชั้นที่ 3 ของ Defense-in-Depth ═══
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select * into v_profile from profiles where id = auth.uid();
  if not found or v_profile.is_active is not true then
    raise exception 'ACCOUNT_INACTIVE' using errcode = '28000';
  end if;

  if v_profile.role not in ('owner','admin','sales') then
    raise exception 'FORBIDDEN_ROLE' using errcode = '42501';
  end if;

  -- ═══ 2) Duplicate Prevention ชั้น A: ล็อก quotation row กัน concurrent request แข่งกันอ่าน ═══
  select * into v_quotation from quotations where id = p_quotation_id for update;
  if not found then
    raise exception 'QUOTATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- ═══ 3) Duplicate Prevention ชั้น B: มี Job ของ quotation นี้อยู่แล้วหรือยัง → idempotent, คืนของเดิม ═══
  select id into v_existing_job_id from job_orders where quotation_id = p_quotation_id limit 1;
  if v_existing_job_id is not null then
    return v_existing_job_id;   -- ไม่ error, ไม่สร้างซ้ำ — กดปุ่มซ้ำ/double-click ปลอดภัย (Test #16)
  end if;

  if v_quotation.status = 'Confirmed' then
    -- Quotation confirm ไปแล้วแต่หา Job ไม่เจอ = ผิดปกติ ไม่ควรสร้างซ้ำเงียบ ๆ
    raise exception 'QUOTATION_ALREADY_CONFIRMED_NO_JOB' using errcode = 'P0001';
  end if;

  v_code := next_number('JOB', v_period, 'JOB');

  insert into job_orders (
    code, customer_id, item_desc, quotation_id, brand_id,
    due_date, note, job_status,
    sales_subtotal, discount, sales_amount, vat_amount, sales_total,
    created_by
  ) values (
    v_code, v_quotation.customer_id, v_quotation.item_desc, v_quotation.id, v_quotation.brand_id,
    v_quotation.due_date, v_quotation.notes, 'Active',
    v_quotation.subtotal, coalesce(v_quotation.discount, 0),
    (coalesce(v_quotation.subtotal,0) - coalesce(v_quotation.discount,0)), coalesce(v_quotation.vat_amount, 0),
    (coalesce(v_quotation.subtotal,0) - coalesce(v_quotation.discount,0) + coalesce(v_quotation.vat_amount,0)),
    auth.uid()
  ) returning id into v_job_id;

  -- ═══ Copy items + size matrix จาก quotations.items (jsonb) → job_order_items / job_order_variants ═══
  -- โครงสร้างจริงของ quotations.items (ยืนยันจาก AS-IS): [{ desc, qty, price, amount, material_id?, sizes:{size:qty} }]
  for v_item in select * from jsonb_array_elements(coalesce(v_quotation.items, '[]'::jsonb))
  loop
    v_seq := v_seq + 1;

    insert into job_order_items (job_order_id, seq, style_name, unit_price, note)
    values (
      v_job_id,
      v_seq,
      nullif(v_item->>'desc', ''),
      nullif(v_item->>'price', '')::numeric,
      case when v_item ? 'material_id' and v_item->>'material_id' is not null
           then 'material_id: ' || (v_item->>'material_id') else null end
    )
    returning id into v_item_id;

    -- sizes เป็น jsonb object {size: qty} เสมอในโครงสร้างเดิม — เผื่อ item เก่าไม่มี sizes เลยก็ข้ามได้ปลอดภัย
    if jsonb_typeof(v_item->'sizes') = 'object' then
      for v_size_key, v_size_val in select key, value from jsonb_each_text(v_item->'sizes')
      loop
        v_qty := nullif(regexp_replace(coalesce(v_size_val, ''), '[^0-9]', '', 'g'), '')::integer;
        insert into job_order_variants (job_order_item_id, size_label, qty)
        values (v_item_id, v_size_key, coalesce(v_qty, 0));
      end loop;
    end if;
  end loop;

  update quotations set status = 'Confirmed' where id = p_quotation_id;

  insert into job_status_history (job_order_id, field_changed, previous_value, new_value, note, changed_by)
  values (v_job_id, 'job_status', null, 'Active', 'สร้างจาก Quotation ' || v_quotation.code, auth.uid());

  return v_job_id;

exception
  -- ═══ 4) Duplicate Prevention ชั้น C: Partial Unique Index เป็น safety net สุดท้าย ═══
  -- เผื่อ 2 request หลุดรอดผ่านชั้น A/B พร้อมกันจริง ๆ (race ระดับ microsecond) — insert ที่ 2 จะชน unique index
  -- แทนที่จะโยน error ให้ผู้ใช้ ให้ query กลับแล้วคืน Job ที่ถูกสร้างสำเร็จให้แทน (UI ไม่เห็นความต่าง) (Test #17)
  when unique_violation then
    select id into v_existing_job_id from job_orders where quotation_id = p_quotation_id limit 1;
    if v_existing_job_id is not null then
      return v_existing_job_id;
    end if;
    raise;  -- ถ้า unique_violation จากสาเหตุอื่นจริง ๆ (ไม่ใช่ quotation_id) ให้ error ออกไปตามปกติ
end;
$$;

comment on function confirm_quotation_to_job(uuid) is
  'Phase 1B Stage 3 (FROZEN Spec, Rev.2): หัวใจของ Confirm Job Flow — 4-Layer Defense-in-Depth (UI/Server Action/RPC-internal/RLS), 3-Layer Duplicate Prevention (row lock + idempotent check + unique index safety net), atomic ทั้งฟังก์ชัน (transaction เดียว, error กลางทาง = rollback หมดอัตโนมัติเพราะเป็น plpgsql function เดียว)';

-- ═══ DB-level Grant: จำกัดว่าใครเรียก RPC นี้ได้เลย (ชั้นที่ 3 ของ defense-in-depth — เหมือน next_number()) ═══
revoke all on function confirm_quotation_to_job(uuid) from public;
grant execute on function confirm_quotation_to_job(uuid) to authenticated;
-- anon เรียกไม่ได้เด็ดขาด (Test #14); authenticated เรียกได้แต่ต้องผ่านเช็ก role/is_active ภายในฟังก์ชันข้างบนอีกชั้น (Test #12-13,15)
