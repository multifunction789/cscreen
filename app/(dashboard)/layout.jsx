// app/(dashboard)/layout.jsx [MODIFY] — ตาม Spec Folder Structure section 4:
// "เรียก getSessionProfile() ฝั่ง server ก่อน render"
//
// เดิมไฟล์นี้เป็น 'use client' ทั้งไฟล์ (ดู deployment report Stage 6 หัวข้อ judgment call) —
// การเรียกฟังก์ชัน server-only "ก่อน render" ต้องทำจาก Server Component เท่านั้น จึงแยกไฟล์นี้
// เป็น 2 ชั้น: ชั้นนอก (ไฟล์นี้) เป็น async Server Component ล้วน ๆ ทำหน้าที่ดึง session/profile
// อย่างเดียว ส่วน UI ที่ interactive เดิมทั้งหมด (mobileOpen state, Sidebar, Topbar, ErrorBoundary)
// ย้ายไปอยู่ components/layout/DashboardShell.jsx ('use client') แทน — พฤติกรรม UI เดิมไม่เปลี่ยน
// เลยแม้แต่จุดเดียว มีแค่ Topbar ที่ได้รับ profile จริงแทนชื่อปลอมจาก localStorage (ดู Topbar.jsx)
//
// หมายเหตุสำคัญ (บันทึกไว้ตาม Spec: "ห้ามเดา รายงานทุก judgment call"): การเช็กสิทธิ์ที่นี่ไม่ใช่
// authorization gate จริง เพราะ Layout ไม่ re-render ทุก navigation (Next.js "Partial Rendering" —
// ดู node_modules/next/dist/docs/.../02-guides/authentication.md หัวข้อ "Layouts and auth checks"
// ที่เตือนไว้ตรง ๆ ว่าอย่าพึ่ง Layout เป็นด่านตรวจสิทธิ์เดียว) จุดบังคับสิทธิ์จริงคือ proxy.ts
// (รันก่อนถึง Layout นี้เสมอ เพราะ matcher ครอบ (dashboard)/:path* ทั้งหมด) ประกอบกับ
// requireSession()/requireRole() ที่ทุกหน้า/ทุก Server Action เรียกเองอีกชั้นเสมอ (defense-in-depth
// เดียวกับที่ใช้กับ RPC/RLS ทุกจุดในโปรเจกต์นี้) — ฟังก์ชัน getSessionProfile() ที่ Spec สั่งให้
// เรียกตรงนี้จึงถูกออกแบบเป็นฟังก์ชัน "สำหรับแสดงผล" อย่างเดียว (คืน null เงียบ ๆ ถ้าไม่มี session
// แทนที่จะ throw/redirect) ส่วน redirect กันเหนียวด้านล่างเป็นแค่ safety net เผื่อ edge case
// (เช่น session หมดอายุพอดีระหว่าง proxy เช็กผ่านกับตอน layout render จริง) ไม่ใช่กลไกหลัก
import { redirect } from 'next/navigation'
import { getSessionProfile } from '@/lib/actions/auth.actions'
import DashboardShell from '@/components/layout/DashboardShell'

export default async function DashboardLayout({ children }) {
  const session = await getSessionProfile()

  if (!session) {
    redirect('/login')
  }

  return <DashboardShell profile={session.profile}>{children}</DashboardShell>
}
