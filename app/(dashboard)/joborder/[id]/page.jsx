// app/(dashboard)/joborder/[id]/page.jsx — Job Order Detail (Server Component)
// Stage 7 Cutover: ย้ายมาจาก /joborder-v2/[id] เดิม (component ยังอยู่ที่
// components/joborder-v2/JobOrderDetail.jsx — ชื่อโฟลเดอร์ภายในไม่กระทบ URL จึงไม่ได้ย้าย)
// Next.js 16: `params` เป็น Promise แล้ว (ดู node_modules/next/dist/docs — breaking change จาก
// เวอร์ชันก่อนหน้า) ต้อง await ก่อนใช้เสมอ
import { notFound } from 'next/navigation'
import { getJobOrder } from '@/lib/actions/job-order.actions'
import { getSessionProfile } from '@/lib/actions/auth.actions'
import JobOrderDetail from '@/components/joborder-v2/JobOrderDetail'

export default async function JobOrderDetailPage({ params }) {
  const { id } = await params
  const [{ data: job, error }, session] = await Promise.all([
    getJobOrder(id),
    getSessionProfile(),
  ])

  if (error || !job) {
    notFound()
  }

  return <JobOrderDetail initialJob={job} currentRole={session?.profile?.role} />
}
