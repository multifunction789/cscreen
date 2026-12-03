'use server'
// lib/actions/quotation.actions.ts — เฉพาะส่วนที่เกี่ยวกับ Confirm Job (ตาม Spec section 4)
// ฟอร์ม Quotation หลัก (insert/update/delete/list) ยังคงเรียก lib/db.js เดิมจากหน้า UI โดยตรง
import { requireRole, AuthorizationError } from '@/lib/actions/auth.actions'
import { createClient } from '@/lib/supabase/server'
import { confirmQuotationToJob } from '@/lib/actions/job-order.actions'
import { getQuotationStatus } from '@/lib/repositories/quotation.repo'

function actionErrorMessage(e: unknown): string {
  if (e instanceof AuthorizationError) return e.message
  if (e instanceof Error) return e.message
  return 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ'
}

/**
 * ปุ่ม "✅ ยืนยันรับงาน" บนหน้า Quotation — เช็กสถานะปัจจุบันให้ข้อความชัดเจนก่อน แล้วค่อยเรียก
 * confirmQuotationToJob() (RPC ตัวจริงอยู่ที่ job-order.actions.ts อยู่แล้ว — ไม่เขียนซ้ำ)
 */
export async function confirmQuotation(quotationId: string) {
  try {
    await requireRole(['owner', 'admin', 'sales'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }

  const supabase = await createClient()
  const { data: quotation, error: fetchError } = await getQuotationStatus(supabase, quotationId)
  if (fetchError) return { data: null, error: fetchError.message }
  if (!quotation) return { data: null, error: 'ไม่พบใบเสนอราคานี้' }
  if (quotation.status === 'ปฏิเสธ') {
    return { data: null, error: 'ใบเสนอราคานี้ถูกปฏิเสธแล้ว — ยืนยันรับงานไม่ได้' }
  }

  return confirmQuotationToJob(quotationId)
}
