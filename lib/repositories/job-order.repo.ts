// lib/repositories/job-order.repo.ts — เข้าถึง Supabase อย่างเดียว (ตาม Spec section 4/5:
// Repository "ไม่มี business logic") ทุกฟังก์ชันรับ SupabaseClient ที่สร้างจาก
// lib/supabase/server.ts (createClient()) เข้ามาเป็น argument แรกเสมอ — ไม่สร้าง client เอง
// ในไฟล์นี้ เพื่อให้ Service/Action เป็นคนคุม client instance (ตาม README: "never share a client
// across requests" — สร้างครั้งเดียวต่อ request แล้วส่งต่อ ไม่ใช่สร้างใหม่ทุกฟังก์ชัน)
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export interface JobOrderFilters {
  search?: string
  jobStatus?: string
  productionStatus?: string
}

export async function rpcNextNumber(
  supabase: SupabaseClient,
  docType: string,
  period: string,
  prefix: string
): Promise<{ code: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('next_number', {
    p_doc_type: docType,
    p_period: period,
    p_prefix: prefix,
  })
  if (error) return { code: null, error: error.message }
  return { code: data as string, error: null }
}

export async function rpcConfirmQuotationToJob(
  supabase: SupabaseClient,
  quotationId: string
): Promise<{ jobOrderId: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('confirm_quotation_to_job', {
    p_quotation_id: quotationId,
  })
  if (error) return { jobOrderId: null, error: error.message }
  return { jobOrderId: data as string, error: null }
}

export async function listJobOrders(supabase: SupabaseClient, filters: JobOrderFilters = {}) {
  let query = supabase
    .from('job_orders')
    .select(
      `id, code, item_desc, due_date, is_urgent, next_action, revision, assigned_to, problem_note,
       job_status, payment_status, artwork_status, production_status,
       created_at, quotation_id, invoice_id, items,
       customers ( id, name ),
       brands ( id, code, name ),
       job_order_items ( id, quantity, job_order_variants ( qty ) )`
    )
    .order('created_at', { ascending: false })

  if (filters.jobStatus) query = query.eq('job_status', filters.jobStatus)
  if (filters.productionStatus) query = query.eq('production_status', filters.productionStatus)
  if (filters.search) {
    const search = filters.search.replace(/[,%()\\]/g, ' ').trim()
    if (search) query = query.or(`code.ilike.%${search}%,item_desc.ilike.%${search}%`)
  }

  return query
}

export async function getJobOrderById(supabase: SupabaseClient, id: string) {
  return supabase
    .from('job_orders')
    .select(
      `*,
       invoices ( id, code, items ),
       customers ( id, name, phone, address, drive_folder_id ),
       brands ( id, code, name ),
       assigned_profile:profiles!job_orders_assigned_to_fkey ( id, full_name ),
       created_by_profile:profiles!job_orders_created_by_fkey ( id, full_name ),
       job_order_items ( *, job_order_variants ( * ) ),
       job_files ( * ),
       job_status_history ( *, changed_by_profile:profiles ( full_name ) )`
    )
    .eq('id', id)
    .maybeSingle()
}

export interface CreateQuickJobInput {
  customer_id: string
  item_desc: string
  due_date: string | null
  is_urgent: boolean
  note: string | null
  brand_id: string | null
  code: string
  created_by: string
}

export async function insertQuickJob(supabase: SupabaseClient, input: CreateQuickJobInput) {
  return supabase
    .from('job_orders')
    .insert({
      code: input.code,
      customer_id: input.customer_id,
      item_desc: input.item_desc,
      due_date: input.due_date,
      is_urgent: input.is_urgent,
      note: input.note,
      brand_id: input.brand_id,
      created_by: input.created_by,
      quotation_id: null,
      invoice_id: null,
      job_status: 'Active',
    })
    .select()
    .single()
}

export type StatusField =
  | 'job_status'
  | 'payment_status'
  | 'artwork_status'
  | 'production_status'
  | 'next_action'


