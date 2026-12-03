// lib/services/pricing.service.ts — business logic คำนวณ VAT/Discount/ยอดรวม ล้วน ๆ
// ไม่ import Supabase (ตาม Spec section 5 หลักการ Service) — รวมสูตรที่เคย copy ซ้ำหลายหน้า
// (quotation/page.jsx, joborder/page.jsx เดิม) มาไว้จุดเดียว (แก้ AS-IS ปัญหา #9)
export interface PriceableItem {
  qty: number
  unit_price: number
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function calcItemAmount(item: PriceableItem): number {
  return round2((item.qty || 0) * (item.unit_price || 0))
}

export function calcSubtotal(items: PriceableItem[]): number {
  return round2(items.reduce((sum, it) => sum + calcItemAmount(it), 0))
}

export interface PriceSnapshot {
  sales_subtotal: number
  discount: number
  sales_amount: number
  vat_amount: number
  sales_total: number
}

/**
 * คำนวณ Price Snapshot ตาม Spec section 2 (job_orders columns):
 * sales_amount  = sales_subtotal - discount            (Ex VAT)
 * sales_total   = sales_amount + vat_amount            (ยอดที่ลูกค้าต้องจ่ายจริง)
 */
export function calcPriceSnapshot(params: {
  subtotal: number
  discount: number
  vatPct: number
}): PriceSnapshot {
  const subtotal = params.subtotal || 0
  const discount = params.discount || 0
  const salesAmount = round2(subtotal - discount)
  const vatAmount = round2((salesAmount * (params.vatPct || 0)) / 100)
  const salesTotal = round2(salesAmount + vatAmount)
  return {
    sales_subtotal: round2(subtotal),
    discount: round2(discount),
    sales_amount: salesAmount,
    vat_amount: vatAmount,
    sales_total: salesTotal,
  }
}

export function sumVariantQty(variants: { qty: number }[]): number {
  return variants.reduce((sum, v) => sum + (v.qty || 0), 0)
}
