'use server'
import { createClient } from '@/lib/supabase/server'
import { requireRole, requireSession } from '@/lib/actions/auth.actions'
import { revalidatePath } from 'next/cache'

async function mutate(name: string, input: Record<string, unknown>) {
  try {
    await requireRole(['owner','admin','production'])
    const db = await createClient()
    const { data, error } = await db.rpc(name, input)
    if (!error) { revalidatePath('/stock'); revalidatePath('/stock-in') }
    return { data, error: error?.message || null }
  } catch (e) { return { data: null, error: e instanceof Error ? e.message : 'บันทึกสต๊อกไม่สำเร็จ' } }
}
export async function createMaterial(input: { name: string; unit: string; category: string; min: number }) {
  return mutate('create_material', { p_name: input.name, p_unit: input.unit, p_category: input.category, p_min: input.min })
}
export async function receiveMaterial(input: { requestId: string; materialId: string; qty: number; cost: number; supplierId: string | null; date: string; note: string; image: string | null; vat: number }) {
  return mutate('receive_material', { p_request_id: input.requestId, p_material_id: input.materialId, p_qty: input.qty, p_cost: input.cost, p_supplier_id: input.supplierId, p_received_at: input.date, p_note: input.note, p_image_url: input.image, p_vat: input.vat })
}
export async function moveMaterial(input: { requestId: string; materialId: string; jobId: string; kind: string; qty: number; note: string }) {
  return mutate('move_job_material', { p_request_id: input.requestId, p_material_id: input.materialId, p_job_id: input.jobId, p_kind: input.kind, p_qty: input.qty, p_note: input.note })
}
export async function listStockMovements() {
  try {
    await requireSession()
    const db = await createClient()
    const { data, error } = await db.from('stock_movements').select('*,materials(name,unit),job_orders(code)').order('created_at',{ascending:false}).limit(100)
    return { data, error: error?.message || null }
  } catch (e) { return { data: null, error: e instanceof Error ? e.message : 'โหลดประวัติไม่สำเร็จ' } }
}
