'use server'
// lib/actions/brand.actions.ts — CRUD brands (ตาม Spec section 4/5: read = ทุก role ที่ active,
// write = owner/admin เท่านั้น) — Stage 6 นี้เป็นแค่ CRUD พื้นฐาน (UI Template เต็มรูปแบบเป็น Phase 2)
import { revalidatePath } from 'next/cache'
import { requireSession, requireRole, AuthorizationError } from '@/lib/actions/auth.actions'
import { createClient } from '@/lib/supabase/server'
import { listBrandsRaw, insertBrand, updateBrandById, type BrandInput } from '@/lib/repositories/brand.repo'

function actionErrorMessage(e: unknown): string {
  if (e instanceof AuthorizationError) return e.message
  if (e instanceof Error) return e.message
  return 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ'
}

export async function listBrands() {
  try {
    await requireSession()
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  const { data, error } = await listBrandsRaw(supabase)
  return { data, error: error?.message ?? null }
}

export async function createBrand(input: BrandInput) {
  try {
    await requireRole(['owner', 'admin'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  if (!input.code?.trim() || !input.name?.trim()) {
    return { data: null, error: 'กรุณากรอกรหัส Brand และชื่อ Brand' }
  }
  const supabase = await createClient()
  const { data, error } = await insertBrand(supabase, input)
  if (!error) revalidatePath('/settings/brands')
  return { data, error: error?.message ?? null }
}

export async function updateBrand(id: string, input: Partial<BrandInput>) {
  try {
    await requireRole(['owner', 'admin'])
  } catch (e) {
    return { data: null, error: actionErrorMessage(e) }
  }
  const supabase = await createClient()
  const { data, error } = await updateBrandById(supabase, id, input)
  if (!error) revalidatePath('/settings/brands')
  return { data, error: error?.message ?? null }
}
