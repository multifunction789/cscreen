// lib/services/running-number.service.ts — wrapper เรียก RPC next_number() (ตาม Spec section 4)
// business logic ล้วน (คำนวณ period string) ส่วนการยิง Supabase อยู่ใน repository เท่านั้น
import type { SupabaseClient } from '@supabase/supabase-js'
import { rpcNextNumber } from '@/lib/repositories/job-order.repo'

/** period format 'YYMM' ตาม document_sequences (เช่น '2609') — ใช้ พ.ศ. ตัดให้เหลือ 2 หลัก? ไม่ใช่
 * — Spec ใช้ ค.ศ. ตรง ๆ (ดู next_number() ตัวอย่าง: to_char(now(), 'YYMM') ของ Postgres คือปี ค.ศ.
 * 2 หลักท้าย ไม่ใช่ พ.ศ.) จึงคำนวณด้วย JS Date ให้ตรงรูปแบบเดียวกันเป๊ะ
 */
export function currentPeriod(date: Date = new Date()): string {
  const yy = String(date.getFullYear() % 100).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${yy}${mm}`
}

export async function generateJobCode(supabase: SupabaseClient): Promise<string> {
  const period = currentPeriod()
  const { code, error } = await rpcNextNumber(supabase, 'JOB', period, 'JOB')
  if (error || !code) {
    throw new Error(`ออกเลขที่ Job ไม่สำเร็จ: ${error ?? 'unknown error'}`)
  }
  return code
}
