'use server'
// lib/actions/job-file.actions.ts — เรียก /api/drive/upload เดิม (ไม่แตะ ตาม Spec section 4)
// แล้ว insert job_files ใหม่ตาม Schema Phase 1B
import { revalidatePath } from 'next/cache'
import { requireRole, requireSession, AuthorizationError } from '@/lib/actions/auth.actions'
import { createClient } from '@/lib/supabase/server'

function actionErrorMessage(e: unknown): string {
  if (e instanceof AuthorizationError) return e.message
  if (e instanceof Error) return e.message
  return 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ'
}

const FILE_TYPES = [
  'artwork',
  'mockup',
  'reference',
  'production',
  'qc',
  'customer_document',
  'marketing',
] as const
export type JobFileType = (typeof FILE_TYPES)[number]

export interface UploadJobFileInput {
  job_order_id: string
  customer_id: string | null
  file_type: JobFileType
  file_name: string
  drive_file_id: string | null
  drive_folder_id: string | null
  url: string
}

/**
 * รับผลลัพธ์จาก /api/drive/upload (ไฟล์ที่อัปโหลดขึ้น Drive แล้วจากฝั่ง Client — เรียกผ่าน
 * driveClient.js เดิม ไม่แตะ) มา insert เป็นแถวใน job_files — Server Action นี้ไม่ได้ทำการอัปโหลด
 * ไฟล์เอง (นั่นยังเป็นหน้าที่ของ /api/drive/upload เดิม) แค่บันทึก metadata ตาม Schema ใหม่
 */
export async function uploadJobFile(input: UploadJobFileInput) {
  let profile
  try {
    profile = await requireRole(['owner', 'admin', 'sales', 'designer', 'production'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  if (!FILE_TYPES.includes(input.file_type)) {
    return { data: null, error: `file_type ไม่ถูกต้อง: ${input.file_type}` }
  }
  if (!input.url) {
    // แก้ AS-IS ปัญหาข้อ 12 (ลูกค้าไม่มี drive_folder_id → error เงียบ) ตาม Spec Test #33 —
    // ต้องแจ้ง error ให้ผู้ใช้เห็นชัดเจน ไม่ปล่อยผ่านเงียบ ๆ
    return { data: null, error: 'อัปโหลดไฟล์ไม่สำเร็จ — ไม่ได้ URL ไฟล์กลับมาจาก Drive' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('job_files')
    .insert({
      job_order_id: input.job_order_id,
      customer_id: input.customer_id,
      file_type: input.file_type,
      file_name: input.file_name,
      drive_file_id: input.drive_file_id,
      drive_folder_id: input.drive_folder_id,
      url: input.url,
      uploaded_by: profile.id,
    })
    .select()
    .single()

  if (!error) revalidatePath(`/joborder/${input.job_order_id}`)
  return { data, error: error?.message ?? null }
}

export async function listJobFiles(jobOrderId: string) {
  try {
    await requireSession()
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('job_files')
    .select('*')
    .eq('job_order_id', jobOrderId)
    .order('uploaded_at', { ascending: false })
  return { data, error: error?.message ?? null }
}
