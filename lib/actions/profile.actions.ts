'use server'
// lib/actions/profile.actions.ts — จัดการ role/Activate พื้นฐาน (owner/admin เท่านั้น) ตาม Spec
// section 4/5 — นี่คือจุดที่ Owner/Admin กด Activate ผู้ใช้ใหม่ (profiles.is_active: false → true)
// ตามที่ Rev.2 กำหนดไว้ (User Provisioning — ไม่ auto-elevate ใครทั้งนั้น)
import { revalidatePath } from 'next/cache'
import { requireRole, AuthorizationError, type Role } from '@/lib/actions/auth.actions'
import { createClient } from '@/lib/supabase/server'
import { listProfilesRaw, updateProfileRoleAndActive } from '@/lib/repositories/profile.repo'

function actionErrorMessage(e: unknown): string {
  if (e instanceof AuthorizationError) return e.message
  if (e instanceof Error) return e.message
  return 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ'
}

export async function listProfiles() {
  try {
    await requireRole(['owner', 'admin'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  const { data, error } = await listProfilesRaw(supabase)
  return { data, error: error?.message ?? null }
}

export async function updateProfileRole(
  userId: string,
  patch: { role?: Role; is_active?: boolean }
) {
  try {
    await requireRole(['owner', 'admin'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }

  const supabase = await createClient()
  const { data, error } = await updateProfileRoleAndActive(supabase, userId, patch)
  if (!error) revalidatePath('/settings/users')
  return { data, error: error?.message ?? null }
}
