// lib/jobOrderV2Ui.js [NEW] — ค่าคงที่/helper UI ที่ใช้ร่วมกันระหว่างหน้า List/New/Detail ของ
// Job Order V2 เท่านั้น (ไม่ใช่ business logic — แค่ label/สี badge ใช้กับ globals.css ที่มีอยู่แล้ว)
export const JOB_STATUS_OPTIONS = ['Active', 'On Hold', 'Completed', 'Cancelled']
export const PAYMENT_STATUS_OPTIONS = ['Unpaid', 'Partially Paid', 'Paid']
export const ARTWORK_STATUS_OPTIONS = [
  'Not Started', 'Designing', 'Waiting Customer Approval', 'Revision', 'Approved',
]
export const PRODUCTION_STATUS_OPTIONS = [
  'Waiting', 'Preparing', 'In Production', 'QC', 'Ready to Deliver', 'Delivered',
]

export const JOB_STATUS_BADGE = {
  'Active': 'badge badge-blue',
  'On Hold': 'badge badge-yellow',
  'Completed': 'badge badge-green',
  'Cancelled': 'badge badge-gray',
}
export const PAYMENT_STATUS_BADGE = {
  'Unpaid': 'badge badge-red',
  'Partially Paid': 'badge badge-yellow',
  'Paid': 'badge badge-green',
}
export const ARTWORK_STATUS_BADGE = {
  'Not Started': 'badge badge-gray',
  'Designing': 'badge badge-cyan',
  'Waiting Customer Approval': 'badge badge-yellow',
  'Revision': 'badge badge-red',
  'Approved': 'badge badge-green',
}
export const PRODUCTION_STATUS_BADGE = {
  'Waiting': 'badge badge-gray',
  'Preparing': 'badge badge-purple',
  'In Production': 'badge badge-blue',
  'QC': 'badge badge-cyan',
  'Ready to Deliver': 'badge badge-yellow',
  'Delivered': 'badge badge-green',
}

export const DEFAULT_SIZES = ['SS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL']

export const FILE_TYPE_LABEL = {
  artwork: 'ไฟล์งานออกแบบ',
  mockup: 'Mockup',
  reference: 'ภาพอ้างอิง',
  production: 'ไฟล์ผลิต',
  qc: 'รูป QC',
  customer_document: 'เอกสารลูกค้า',
  marketing: 'การตลาด',
}
