-- Receipt settlement is atomic and repeatable. Historical paid receipts are
-- NOT replayed into transactions: existing reconciliation needs human review.
begin;
alter table receipts add column if not exists request_id uuid unique;
alter table transactions add column if not exists receipt_id uuid references receipts(id) on delete restrict;
alter table transactions add column if not exists supplier_id uuid references suppliers(id) on delete set null;
create unique index if not exists transactions_receipt_unique on transactions(receipt_id) where receipt_id is not null;

create or replace function create_invoice_receipt(p_invoice_id uuid,p_amount numeric,p_request_id uuid default gen_random_uuid())
returns receipts language plpgsql security definer set search_path=public,pg_temp as $$
declare inv invoices; rec receipts; reserved numeric;
begin
  perform workflow_role(array['owner','admin','sales','accounting']);
  if p_request_id is null then raise exception 'ไม่มีรหัสคำขอ'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
  select * into rec from receipts where request_id=p_request_id;
  if found then
    if rec.invoice_id is distinct from p_invoice_id or rec.total <> round(p_amount,2) then raise exception 'คำขอนี้ถูกใช้กับใบเสร็จอื่นแล้ว'; end if;
    return rec;
  end if;
  select * into inv from invoices where id=p_invoice_id for update;
  if not found then raise exception 'ไม่พบใบแจ้งหนี้'; end if;
  select coalesce(sum(total),0) into reserved from receipts where invoice_id=inv.id;
  if p_amount is null or round(p_amount,2) <= 0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2) > inv.total-reserved then raise exception 'ยอดรับเงินต้องมากกว่าศูนย์และไม่เกินยอดที่ยังไม่ได้ออกใบเสร็จ'; end if;
  insert into receipts(code,invoice_id,customer_id,total,paid,document_date,request_id)
  values(next_number('REC',to_char(now() at time zone 'Asia/Bangkok','YYMM'),'REC'),inv.id,inv.customer_id,round(p_amount,2),false,(now() at time zone 'Asia/Bangkok')::date,p_request_id) returning * into rec;
  return rec;
end $$;

create or replace function settle_receipt(p_receipt_id uuid,p_method text)
returns receipts language plpgsql security definer set search_path=public,pg_temp as $$
declare rec receipts; inv invoices; invoice_ref uuid; paid_total numeric;
begin
  perform workflow_role(array['owner','admin','accounting']);
  if p_method not in ('โอน','เงินสด','เช็ค','บัตรเครดิต') then raise exception 'วิธีชำระเงินไม่ถูกต้อง'; end if;
  select invoice_id into invoice_ref from receipts where id=p_receipt_id;
  -- Invoice lock serializes different installments as well as repeated clicks.
  if invoice_ref is null then raise exception 'ต้องเชื่อมใบแจ้งหนี้ก่อนยืนยันรับเงิน'; end if;
  select * into inv from invoices where id=invoice_ref for update;
  select * into rec from receipts where id=p_receipt_id for update;
  if not found then raise exception 'ไม่พบใบเสร็จ'; end if;
  if rec.paid then return rec; end if;
  if rec.total <= 0 or rec.total is null then raise exception 'ยอดรับเงินไม่ถูกต้อง'; end if;
  select coalesce(sum(total),0) into paid_total from receipts where invoice_id=invoice_ref and paid;
  if paid_total+rec.total > inv.total then raise exception 'ยอดรับเงินเกินยอดใบแจ้งหนี้ กรุณาตรวจสอบ'; end if;
  insert into transactions(code,description,type,amount,transaction_date,invoice_id,receipt_id)
  values('TX-'||rec.id::text,'รับชำระ '||rec.code,'รายรับ',rec.total,(now() at time zone 'Asia/Bangkok')::date,rec.invoice_id,rec.id);
  update receipts set paid=true,paid_at=now(),payment_method=p_method where id=rec.id returning * into rec;
  update job_orders set payment_status=case when paid_total+rec.total >= inv.total then 'Paid' else 'Partially Paid' end where invoice_id=inv.id;
  return rec;
end $$;

create or replace function protect_paid_receipt()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then
    if new.paid then raise exception 'กรุณายืนยันรับเงินจริงหลังสร้างใบเสร็จ'; end if;
    return new;
  end if;
  if tg_op='DELETE' then
    if old.paid then raise exception 'ใบเสร็จรับเงินแล้ว ห้ามลบ ต้องใช้กระบวนการยกเลิกและกลับรายการ'; end if;
    return old;
  end if;
  if old.paid and (new.total is distinct from old.total or new.invoice_id is distinct from old.invoice_id or new.paid is distinct from old.paid) then raise exception 'ไม่สามารถแก้ยอดใบเสร็จที่รับเงินแล้ว'; end if;
  if new.paid and not old.paid and not exists(select 1 from transactions where receipt_id=new.id and amount=new.total) then raise exception 'กรุณายืนยันรับเงินผ่านระบบรับชำระ'; end if;
  return new;
end $$;
create trigger trg_protect_paid_receipt before insert or update or delete on receipts for each row execute function protect_paid_receipt();

create or replace function protect_receipt_transaction()
returns trigger language plpgsql as $$
begin
  if old.receipt_id is not null then raise exception 'รายการรับเงินจากใบเสร็จต้องแก้ผ่านกระบวนการกลับรายการ'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger trg_protect_receipt_transaction before update or delete on transactions for each row execute function protect_receipt_transaction();
revoke all on function create_invoice_receipt(uuid,numeric,uuid),settle_receipt(uuid,text),protect_paid_receipt(),protect_receipt_transaction() from public;
grant execute on function create_invoice_receipt(uuid,numeric,uuid),settle_receipt(uuid,text) to authenticated;
commit;
