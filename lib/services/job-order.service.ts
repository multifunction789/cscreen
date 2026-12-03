import type { SupabaseClient } from '@supabase/supabase-js'
import { rpcConfirmQuotationToJob, listJobOrders, getJobOrderById, insertQuickJob, type JobOrderFilters, type StatusField } from '@/lib/repositories/job-order.repo'
import type { JobOrderItemInput } from '@/lib/repositories/job-order-item.repo'
import { generateJobCode } from '@/lib/services/running-number.service'
import { jobQuantity, validateJobItems } from '@/lib/workflow.mjs'

export async function confirmQuotationToJobService(db: SupabaseClient, id: string) {
  const { jobOrderId, error } = await rpcConfirmQuotationToJob(db, id)
  return { data: jobOrderId, error }
}
export async function listJobOrdersService(db: SupabaseClient, filters: JobOrderFilters = {}) {
  const { data, error } = await listJobOrders(db, filters)
  if (error) return { data: null, error: error.message }
  return { data: (data || []).map(j => ({ ...j, total_qty: jobQuantity(j), legacy_marker: j.items?.type === 'size_matrix' ? 'size_matrix' : null })), error: null }
}
export async function getJobOrderService(db: SupabaseClient, id: string) {
  const { data, error } = await getJobOrderById(db, id)
  return { data, error: error?.message || (!data ? 'ไม่พบใบงาน' : null) }
}
export interface QuickJobServiceInput {
  customer_id: string; item_desc: string; due_date: string | null;
  is_urgent: boolean; note: string | null; brand_id: string | null; created_by: string;
}
export async function createQuickJobService(db: SupabaseClient, input: QuickJobServiceInput) {
  if (!input.customer_id || !input.item_desc?.trim()) return { data: null, error: 'กรุณาระบุลูกค้าและรายละเอียดงาน' }
  try {
    const code = await generateJobCode(db)
    const { data, error } = await insertQuickJob(db, { ...input, code })
    return { data, error: error?.message || null }
  } catch (e) { return { data: null, error: e instanceof Error ? e.message : 'สร้างใบงานไม่สำเร็จ' } }
}
export async function updateJobStatusService(db: SupabaseClient, params: {
  jobOrderId: string; field: StatusField; newValue: string | null;
  note: string | null; changedBy: string; revision: number;
}) {
  const { data, error } = await db.rpc('update_job_workflow', {
    p_job_id: params.jobOrderId, p_patch: { [params.field]: params.newValue }, p_revision: params.revision,
  })
  return { data, error: error?.message || null }
}
export async function updateJobOrderItemsService(db: SupabaseClient, id: string, input: { items: JobOrderItemInput[]; revision: number }) {
  const validationError = validateJobItems(input.items)
  if (validationError) return { data: null, error: validationError }
  const { error } = await db.rpc('replace_job_items', { p_job_id: id, p_items: input.items, p_revision: input.revision })
  if (error) return { data: null, error: error.message }
  return getJobOrderService(db, id)
}
