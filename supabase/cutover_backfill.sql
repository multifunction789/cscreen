-- First installation only, after v24 and before v25 guards are installed.
-- Changes only newly added fields. Never infer payment from invoice deposits.
update job_orders j set
  sales_subtotal=i.subtotal, discount=coalesce(i.discount,0),
  sales_amount=coalesce(i.subtotal,0)-coalesce(i.discount,0),
  vat_amount=coalesce(i.vat_amount,0), sales_total=i.total,
  payment_status=case
    when (select coalesce(sum(r.total),0) from receipts r where r.invoice_id=i.id and r.paid)>0
      then case when (select coalesce(sum(r.total),0) from receipts r where r.invoice_id=i.id and r.paid)>=i.total then 'Paid' else 'Partially Paid' end
    else 'Unpaid' end
from invoices i where j.invoice_id=i.id;

update brands set name='บริษัท ซี สไตล์ แอพพาเรล จำกัด',
  address='68/148 ซอยอยู่วิทยา 18 ถนนสุวินทวงศ์ แขวงกระทุ่มราย เขตหนองจอก กรุงเทพมหานคร 10530',
  tax_id='0105569169805' where code='CSCREEN';
