// lib/repositories/brand.repo.ts
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export async function listBrandsRaw(supabase: SupabaseClient) {
  return supabase.from('brands').select('*').order('is_default', { ascending: false }).order('name')
}

export interface BrandInput {
  code: string
  name: string
  legal_name: string | null
  address: string | null
  tax_id: string | null
  phone: string | null
  email: string | null
  is_active: boolean
}

export async function insertBrand(supabase: SupabaseClient, input: BrandInput) {
  return supabase.from('brands').insert(input).select().single()
}

export async function updateBrandById(
  supabase: SupabaseClient,
  id: string,
  input: Partial<BrandInput>
) {
  return supabase.from('brands').update(input).eq('id', id).select().maybeSingle()
}
