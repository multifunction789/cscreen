// Shared, browser-safe rules. Dates are business dates in Bangkok, not UTC days.
export const businessDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date)

export const isClosedJob = job => ['Completed', 'Cancelled'].includes(job.job_status)
  || (!job.job_status && job.status === 'ส่งงานแล้ว')

export function deadlineState(job, today = businessDate()) {
  if (isClosedJob(job)) return 'closed'
  if (!job.due_date) return 'missing'
  if (job.due_date < today) return 'overdue'
  return job.due_date === today ? 'today' : 'upcoming'
}

export function itemQuantity(item) {
  const variants = item.job_order_variants || item.variants || []
  if (variants.length) return variants.reduce((sum, v) => sum + Number(v.qty || 0), 0)
  return Number(item.quantity || 0)
}

export function jobQuantity(job) {
  if (job.job_order_items?.length) return job.job_order_items.reduce((sum, it) => sum + itemQuantity(it), 0)
  const rows = job.items?.rows || (Array.isArray(job.items) ? job.items : [])
  return rows.reduce((sum, row) => {
    const sizes = Object.values(row.qtys || row.sizes || {})
    const sized = sizes.reduce((n, qty) => n + Number(qty || 0), 0)
    return sum + (sized || Number(row.quantity || row.qty || 0))
  }, 0)
}

export const STATUS_LABELS = {
  Active: 'กำลังดำเนินการ', 'On Hold': 'พักงาน', Completed: 'ปิดงานแล้ว', Cancelled: 'ยกเลิก',
  Unpaid: 'ยังไม่รับชำระ', 'Partially Paid': 'รับชำระบางส่วน', Paid: 'รับชำระครบ',
  'Not Started': 'ยังไม่เริ่มแบบ', Designing: 'กำลังออกแบบ',
  'Waiting Customer Approval': 'รอลูกค้าอนุมัติ', Revision: 'แก้ไขแบบ', Approved: 'อนุมัติแบบแล้ว',
  Waiting: 'รอเตรียมงาน', Preparing: 'เตรียมวัสดุ/ไฟล์', 'In Production': 'กำลังผลิต',
  QC: 'ตรวจคุณภาพ', 'Ready to Deliver': 'พร้อมส่ง', Delivered: 'ส่งมอบแล้ว',
}

export function validateJobItems(items) {
  if (!Array.isArray(items) || !items.length) return 'กรุณาเพิ่มรายการอย่างน้อยหนึ่งรายการ'
  for (const [index, item] of items.entries()) {
    const fail = text => `รายการที่ ${index + 1}: ${text}`
    if (!item.style_name?.trim()) return fail('กรุณาระบุชื่อรายการ')
    if (!Number.isFinite(item.quantity) || item.quantity < 0) return fail('จำนวนต้องเป็นศูนย์หรือมากกว่า')
    if (!Array.isArray(item.variants)) return fail('ข้อมูลไซส์ไม่ถูกต้อง')
    const labels = new Set()
    for (const variant of item.variants) {
      if (!variant.size_label?.trim() || labels.has(variant.size_label.trim())) return fail('ไซส์ต้องไม่ว่างหรือซ้ำกัน')
      if (!Number.isInteger(variant.qty) || variant.qty < 0) return fail('จำนวนต่อไซส์ต้องเป็นจำนวนเต็มที่ไม่ติดลบ')
      labels.add(variant.size_label.trim())
    }
    if (itemQuantity(item) <= 0) return fail('กรุณาระบุจำนวน')
    if (item.unit_price != null && (!Number.isFinite(item.unit_price) || item.unit_price < 0)) return fail('ราคาไม่ถูกต้อง')
    if (item.color_count != null && (!Number.isInteger(item.color_count) || item.color_count < 0)) return fail('จำนวนสีไม่ถูกต้อง')
  }
  return null
}

function stableJson(value) {
  if (Array.isArray(value)) return value.map(stableJson)
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableJson(value[key])]))
  return value
}
export function invoiceSourceChanged(job) {
  const items = job.job_order_items || []
  if (!job.invoices?.items || !items.length || items.some(it => !it.source_data)) return false
  const snapshot = [...items].sort((a,b) => a.seq-b.seq).map(it => it.source_data)
  return JSON.stringify(stableJson(snapshot)) !== JSON.stringify(stableJson(job.invoices.items))
}
