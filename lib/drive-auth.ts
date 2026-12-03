import 'server-only'
import { createClient } from '@/lib/supabase/server'

export async function authorizeDrive() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { db, error: 'กรุณาเข้าสู่ระบบ', status: 401 }
  const { data: profile } = await db.from('profiles').select('role,is_active').eq('id', user.id).maybeSingle()
  if (!profile?.is_active || !['owner','admin','sales','designer','production'].includes(profile.role)) return { db, error: 'ไม่มีสิทธิ์จัดการไฟล์', status: 403 }
  return { db, error: null, status: 200 }
}
