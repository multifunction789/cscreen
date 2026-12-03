'use client'
// app/(auth)/login/page.jsx [KEEP — เพิ่ม logic redirect กลับถ้า login แล้ว] ตาม Spec Folder
// Structure section 4 — เพิ่ม 3 อย่างเท่านั้น ฟอร์ม/ดีไซน์เดิมไม่แตะ:
// 1) เช็ก session ตอนโหลดหน้า ถ้า login อยู่แล้วเด้งเข้า dashboard ทันที (กันเข้า /login ซ้ำ)
// 2) รับ ?next= ที่ proxy.ts ใส่มาตอน redirect ผู้ใช้ที่ยังไม่ login → login เสร็จพากลับหน้าเดิม
// 3) เปลี่ยนมาใช้ lib/supabase/browser.ts (ตัวใหม่ ไม่มี hardcoded fallback key) แทน
//    lib/supabase.js เดิม — เป็นการเปลี่ยนที่ปลอดภัย (แค่เปลี่ยนจุด import) และคุ้มทำ เพราะหน้า
//    login เป็นจุดที่ signInWithPassword() อ่อนไหวด้านความปลอดภัยที่สุดในระบบ (judgment call
//    ที่บันทึกไว้ใน Stage 6 Deployment Report)
import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/browser'
import Link from 'next/link'

// useSearchParams() ต้องอยู่ใต้ Suspense boundary เสมอ (Next.js บังคับตอน build ถ้าเป็น
// Client Component ที่ static-render ได้ — ดู next.config.ts: cacheComponents ปิดอยู่ จึงยังใช้
// กติกานี้ตามปกติ) จึงแยก LoginForm ออกมาห่อด้วย Suspense ในนี้
export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const nextPath = searchParams.get('next') || '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        router.replace(nextPath)
      } else {
        setCheckingSession(false)
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleLogin(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError(error.message)
      setLoading(false)
    } else {
      router.push(nextPath)
      router.refresh()
    }
  }

  if (checkingSession) return null

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, #1A1A1A 0%, #2D0B0A 50%, #1A1A1A 100%)',
    }}>
      <div style={{
        background: '#fff',
        borderRadius: 16,
        padding: 40,
        width: 400,
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{
            width: 60, height: 60,
            background: 'var(--primary)',
            borderRadius: 14,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 24, fontWeight: 900, color: '#fff',
            margin: '0 auto 10px',
            letterSpacing: -1,
          }}>CS</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)' }}>CSCREEN</h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>Screen Printing ERP</p>
        </div>

        {/* Form */}
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label>อีเมล</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              placeholder="your@email.com"
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>รหัสผ่าน</label>
              <Link href="/forgot-password" style={{ fontSize: 12, color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}>
                ลืมรหัสผ่าน?
              </Link>
            </div>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div style={{
              background: '#FEF2F2', border: '1px solid #FECACA',
              borderRadius: 8, padding: '10px 14px',
              fontSize: 13, color: 'var(--danger)', fontWeight: 500,
            }}>
              ⚠️ {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
            style={{
              width: '100%', justifyContent: 'center',
              padding: '11px 0', fontSize: 14, marginTop: 4,
              opacity: loading ? .7 : 1,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', marginTop: 24 }}>
          CSCREEN v1.0 · ระบบจัดการโรงพิมพ์สกรีน
        </p>
      </div>
    </div>
  )
}
