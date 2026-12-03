// lib/actions/auth.actions.ts — Data Access Layer (DAL) ตาม Spec section 5 +
// Next.js 16 authentication guide (node_modules/next/dist/docs/01-app/02-guides/authentication.md
// หัวข้อ "Creating a Data Access Layer (DAL)")
//
// ไฟล์นี้ไม่ใช่ 'use server' action file ทั่วไป — เป็น DAL ที่ Server Component (page/layout)
// และ Server Action ไฟล์อื่นเรียกใช้ร่วมกัน (ตาม Spec: "requireSession()/requireRole() ก่อนเสมอ")
import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type Role = 'owner' | 'admin' | 'sales' | 'designer' | 'production' | 'accounting'

export interface Profile {
  id: string
  full_name: string
  role: Role
  is_active: boolean
  created_at: string
  updated_at: string
}

export class AuthorizationError extends Error {
  code: 'FORBIDDEN_ROLE'
  constructor(message: string) {
    super(message)
    this.name = 'AuthorizationError'
    this.code = 'FORBIDDEN_ROLE'
  }
}

/**
 * ใช้ใน layout.jsx เท่านั้น — ดึง session + profile เพื่อ "แสดงผล" (ชื่อ/role badge ใน Topbar)
 * ไม่ redirect ถ้าไม่มี session/ไม่ active เพราะ layout ไม่ re-render ทุก navigation
 * (Partial Rendering — ดู authentication.md หัวข้อ "Layouts and auth checks") จุดบังคับสิทธิ์จริง
 * คือ proxy.ts (เช็กก่อนถึง layout เสมอ) + requireSession()/requireRole() ที่ทุกหน้า/ทุก Server
 * Action เรียกเองอีกชั้น — ฟังก์ชันนี้จึงเป็นแค่ชั้นแสดงผล ไม่ใช่ authorization gate
 */
export const getSessionProfile = cache(async (): Promise<{
  user: { id: string; email: string | undefined }
  profile: Profile
} | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()
  if (!profile) return null

  return { user: { id: user.id, email: user.email }, profile: profile as Profile }
})

/**
 * DAL หลัก — เรียกใน "ทุก" data fetch function / page / Server Action / Route Handler ที่แตะ
 * Business Data (ตาม Spec: "requireSession()/requireRole()/RLS/RPC ทุกจุดเช็ก is_active")
 * redirect ไป /login ถ้าไม่มี session, redirect ไป /pending-activation ถ้ามี session แต่ยังไม่
 * ถูก Activate (แยกข้อความ error ชัดเจนระหว่าง 2 กรณีตามที่ Spec ระบุ)
 */
export const requireSession = cache(async (): Promise<{
  user: { id: string; email: string | undefined }
  profile: Profile
}> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile || !profile.is_active) {
    redirect('/pending-activation')
  }

  return { user: { id: user.id, email: user.email }, profile: profile as Profile }
})

/**
 * เรียกหลัง requireSession() เสมอ (จึงเช็ก is_active ผ่านมาแล้ว) — เช็กเพิ่มว่า role อยู่ใน
 * รายการที่อนุญาตหรือไม่ ถ้าไม่ผ่าน throw AuthorizationError (ไม่ redirect เพราะผู้ใช้ login/active
 * ถูกต้องแล้ว แค่ role ไม่พอ — ให้ Server Action ที่เรียกจับ error นี้ไปคืนเป็นข้อความให้ UI แสดงเอง)
 */
export async function requireRole(roles: Role[]): Promise<Profile> {
  const { profile } = await requireSession()
  if (!roles.includes(profile.role)) {
    throw new AuthorizationError(
      `ต้องมีสิทธิ์ ${roles.join('/')} เท่านั้น (บัญชีนี้คือ ${profile.role})`
    )
  }
  return profile
}
