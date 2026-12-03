// lib/repositories/quotation.repo.ts — เฉพาะส่วนที่เกี่ยวกับ Confirm Job (ตาม Spec section 4:
// "เฉพาะส่วนที่เกี่ยวกับ Confirm — ฟอร์มเดิมยังใช้ lib/db.js ต่อ") ฟอร์ม Quotation หลัก
// (insert/update/delete/list) ยังคงเรียก lib/db.js เดิม 100% ไม่แตะที่นี่
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export async function getQuotationStatus(supabase: SupabaseClient, quotationId: string) {
  return supabase.from('quotations').select('id, code, status').eq('id', quotationId).maybeSingle()
}
