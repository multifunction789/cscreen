// lib/repositories/job-order-item.repo.ts — CRUD job_order_items/job_order_variants
import 'server-only'


export interface VariantInput {
  size_label: string
  qty: number
}

export interface JobOrderItemInput {
  quantity: number
  unit: string
  source_data?: unknown
  production_details?: unknown
  seq: number
  style_name: string | null
  fabric_type: string | null
  shirt_color: string | null
  screen_color: string | null
  technique: string | null
  print_position: string | null
  color_count: number | null
  unit_price: number | null
  note: string | null
  variants: VariantInput[]
}


