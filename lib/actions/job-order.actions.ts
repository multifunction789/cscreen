'use server'
// lib/actions/job-order.actions.ts — ตาม Spec section 4/5
// รับ input จาก UI, เรียก requireSession()/requireRole() ก่อนเสมอ, ไม่มี business logic เอง
// แค่ประสาน Service แล้วคืนผลลัพธ์/error ที่ UI ใช้ได้ตรง ๆ (รูปแบบ { data, error })
import { revalidatePath } from 'next/cache'
import { requireSession, requireRole, AuthorizationError } from '@/lib/actions/auth.actions'
import { createClient } from '@/lib/supabase/server'
import {
  confirmQuotationToJobService,
  listJobOrdersService,
  getJobOrderService,
  createQuickJobService,
  updateJobStatusService,
  updateJobOrderItemsService,
} from '@/lib/services/job-order.service'
import type { JobOrderFilters, StatusField } from '@/lib/repositories/job-order.repo'
import type { JobOrderItemInput } from '@/lib/repositories/job-order-item.repo'

function actionErrorMessage(e: unknown): string {
  if (e instanceof AuthorizationError) return e.message
  if (e instanceof Error) return e.message
  return 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ'
}

export async function confirmQuotationToJob(quotationId: string) {
  try {
    await requireRole(['owner', 'admin', 'sales'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  const result = await confirmQuotationToJobService(supabase, quotationId)
  if (!result.error) {
    revalidatePath('/joborder')
    revalidatePath('/quotation')
  }
  return result
}

export async function listJobOrders(filters: JobOrderFilters = {}) {
  try {
    await requireSession()
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  return listJobOrdersService(supabase, filters)
}

export async function getJobOrder(id: string) {
  try {
    await requireSession()
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  return getJobOrderService(supabase, id)
}

export interface CreateQuickJobFormInput {
  customer_id: string
  item_desc: string
  due_date: string | null
  is_urgent: boolean
  note: string | null
  brand_id: string | null
}

export async function createQuickJob(input: CreateQuickJobFormInput) {
  let profile
  try {
    profile = await requireRole(['owner', 'admin', 'sales'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  const result = await createQuickJobService(supabase, { ...input, created_by: profile.id })
  if (!result.error) revalidatePath('/joborder')
  return result
}

// role ที่แก้ field ไหนได้ — ตาม Spec section 5 ตาราง Server Action:
// "ตาม field (เช่น artwork_status = designer ทำได้, production_status = production ทำได้)"
//
// สำคัญ: ต้องเป็น "สับเซต" ของ role ที่ RLS policy job_orders_update (migration_v23.sql,
// Stage 5) อนุญาตไว้จริงเสมอ — RLS อนุญาตแค่ owner/admin/sales/designer/production เท่านั้น
// **ไม่รวม accounting เลย** เพราะ payment_status/payments เป็นขอบเขตของ Phase 1D (ดู Spec
// "ขอบเขตของเอกสารนี้" — "payments/receipts/Outstanding (Phase 1D)") ถ้าใส่ 'accounting' ไว้
// ที่นี่โดยไม่มี RLS รองรับ Action จะ "อนุญาต" ผ่านชั้น Server Action แต่ไปตายที่ RLS แทน (permission
// error ที่สับสน) — จึงตัด accounting ออกจนกว่าจะมี migration Phase 1D เปิด RLS ให้เพิ่ม
const FIELD_ROLES: Record<StatusField, string[]> = {
  job_status: ['owner', 'admin'],
  payment_status: ['owner', 'admin'],
  artwork_status: ['owner', 'admin', 'designer'],
  production_status: ['owner', 'admin', 'production'],
  next_action: ['owner', 'admin', 'sales', 'designer', 'production'],
}

export async function updateJobStatus(
  jobOrderId: string,
  field: StatusField,
  newValue: string | null,
  note: string | null = null,
  revision: number = -1
) {
  let profile
  try {
    if (!FIELD_ROLES[field] || field === 'payment_status') return { data: null, error: 'กรุณาบันทึกการรับเงินจริงผ่านใบเสร็จ' }
    profile = await requireRole(FIELD_ROLES[field] as (
      | 'owner'
      | 'admin'
      | 'sales'
      | 'designer'
      | 'production'
      | 'accounting'
    )[])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  const result = await updateJobStatusService(supabase, {
    jobOrderId,
    field,
    newValue,
    note,
    changedBy: profile.id,
    revision,
  })
  if (!result.error) {
    revalidatePath('/joborder')
    revalidatePath(`/joborder/${jobOrderId}`)
    revalidatePath('/production')
    revalidatePath('/dashboard')
  }
  return result
}

export async function updateJobOrderItems(jobOrderId: string, items: JobOrderItemInput[], revision: number = -1) {
  try {
    await requireRole(['owner', 'admin', 'sales', 'designer'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  const result = await updateJobOrderItemsService(supabase, jobOrderId, { items, revision })
  if (!result.error) revalidatePath(`/joborder/${jobOrderId}`)
  return result
}

export async function createJobFromInvoice(invoiceId: string, dueDate: string | null) {
  try {
    await requireRole(['owner', 'admin', 'sales'])
    const db = await createClient()
    const { data, error } = await db.rpc('create_job_from_invoice', { p_invoice_id: invoiceId, p_due_date: dueDate || null })
    if (!error) { revalidatePath('/joborder'); revalidatePath('/invoice'); revalidatePath('/production') }
    return { data, error: error?.message || null }
  } catch (e) { return { data: null, error: actionErrorMessage(e) } }
}

export async function getWorkflowContext() {
  try {
    const { profile } = await requireSession()
    const db = await createClient()
    const { data, error } = await db.rpc('list_job_assignees')
    return { data: { role: profile.role, assignees: data || [] }, error: error?.message || null }
  } catch (e) { return { data: null, error: actionErrorMessage(e) } }
}

export async function updateJobPlan(id: string, patch: Record<string, unknown>, revision: number) {
  try {
    await requireRole(['owner', 'admin', 'sales', 'designer', 'production'])
    const db = await createClient()
    const { error } = await db.rpc('update_job_workflow', { p_job_id: id, p_patch: patch, p_revision: revision })
    if (error) return { data: null, error: error.message }
    revalidatePath('/joborder'); revalidatePath('/production'); revalidatePath('/dashboard')
    return getJobOrderService(db, id)
  } catch (e) { return { data: null, error: actionErrorMessage(e) } }
}

export async function linkJobInvoice(jobId: string, invoiceId: string) {
  try {
    await requireRole(['owner','admin','sales'])
    const db = await createClient()
    const { error } = await db.rpc('link_job_invoice', { p_job_id: jobId, p_invoice_id: invoiceId })
    if (error) return { data: null, error: error.message }
    revalidatePath('/joborder'); revalidatePath('/invoice')
    return getJobOrderService(db, jobId)
  } catch (e) { return { data: null, error: actionErrorMessage(e) } }
}

export async function promoteLegacyJob(jobId: string, revision: number) {
  try {
    await requireRole(['owner','admin','sales','designer'])
    const db = await createClient()
    const { error } = await db.rpc('promote_legacy_job', { p_job_id: jobId, p_revision: revision })
    if (error) return { data: null, error: error.message }
    revalidatePath('/joborder')
    return getJobOrderService(db,jobId)
  } catch (e) { return { data:null,error:e instanceof Error?e.message:'เปิดแก้ไขรายการไม่สำเร็จ' } }
}
