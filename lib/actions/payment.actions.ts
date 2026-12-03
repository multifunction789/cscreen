'use server'
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/actions/auth.actions'
import { createClient } from '@/lib/supabase/server'

export async function createInvoiceReceipt(invoiceId: string, amount: number, requestId: string) {
  try {
    await requireRole(['owner','admin','sales','accounting'])
    if (!Number.isFinite(amount) || amount <= 0) return { data: null, error: 'ยอดรับเงินไม่ถูกต้อง' }
    const db = await createClient()
    const { data, error } = await db.rpc('create_invoice_receipt', { p_invoice_id: invoiceId, p_amount: amount, p_request_id: requestId })
    if (!error) { revalidatePath('/receipt'); revalidatePath('/invoice') }
    return { data, error: error?.message || null }
  } catch (e) { return { data: null, error: e instanceof Error ? e.message : 'สร้างใบเสร็จไม่สำเร็จ' } }
}

export async function settleReceipt(receiptId: string, method: string) {
  try {
    await requireRole(['owner','admin','accounting'])
    const db = await createClient()
    const { data, error } = await db.rpc('settle_receipt', { p_receipt_id: receiptId, p_method: method })
    if (!error) for (const path of ['/receipt','/invoice','/joborder','/production','/dashboard','/finance']) revalidatePath(path)
    return { data, error: error?.message || null }
  } catch (e) { return { data: null, error: e instanceof Error ? e.message : 'รับเงินไม่สำเร็จ' } }
}
