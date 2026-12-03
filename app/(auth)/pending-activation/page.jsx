'use client'
// app/(auth)/pending-activation/page.jsx [NEW] — ไม่อยู่ใน Folder Structure section 4 ของ Spec
// ตรง ๆ แต่จำเป็นเพราะ Spec section 1 แถว 1A-5 ระบุไว้ตรง ๆ ว่า proxy.ts (เดิมชื่อ middleware.ts)
// ต้อง "redirect /login หรือหน้า 'รอ Activate' ถ้าไม่ผ่าน" — หน้านี้คือหน้า "รอ Activate" นั้น
// (สมัคร Auth สำเร็จแต่ profiles.is_active = false ตาม Rev.2 User Provisioning)
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/browser'

export default function PendingActivationPage() {
  const router = useRouter()

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, #1A1A1A 0%, #2D0B0A 50%, #1A1A1A 100%)',
      padding: 20,
    }}>
      <div style={{
        background: '#fff', borderRadius: 16, padding: 40, width: 420, textAlign: 'center',
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
      }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>⏳</div>
        <h1 style={{ fontSize: 19, fontWeight: 800, color: 'var(--text)', marginBottom: 8 }}>
          รอเจ้าของร้าน/แอดมินอนุมัติ
        </h1>
        <p style={{ fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          บัญชีของคุณเข้าสู่ระบบสำเร็จแล้ว แต่ยังไม่ถูกเปิดใช้งาน (Activate) — กรุณาติดต่อเจ้าของร้าน
          หรือแอดมินให้เปิดสิทธิ์การใช้งานจากหน้า &ldquo;ผู้ใช้งาน &amp; สิทธิ์&rdquo; ก่อน
        </p>
        <button onClick={handleLogout} className="btn btn-outline"
          style={{ marginTop: 24, width: '100%', justifyContent: 'center' }}>
          ออกจากระบบ
        </button>
      </div>
    </div>
  )
}
