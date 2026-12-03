// lib/repositories/profile.repo.ts
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Role } from '@/lib/actions/auth.actions'

export async function listProfilesRaw(supabase: SupabaseClient) {
  return supabase.from('profiles').select('*').order('created_at')
}

export async function updateProfileRoleAndActive(
  supabase: SupabaseClient,
  userId: string,
  patch: { role?: Role; is_active?: boolean }
) {
  return supabase.from('profiles').update(patch).eq('id', userId).select().maybeSingle()
}
