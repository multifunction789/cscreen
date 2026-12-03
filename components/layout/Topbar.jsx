'use client'
// components/layout/Topbar.jsx [MODIFY] — ไม่ได้อยู่ใน Folder Structure section 4 ของ Spec ตรง ๆ
// แต่จำเป็นต้องแก้เพราะ Stage 6 เป็นจุดแรกที่เปิด Auth Guard จริง (proxy.ts) — ของเดิมใช้ชื่อปลอม
// จาก localStorage ("เจ้าของร้าน" hardcode) ไม่มีปุ่ม Logout เลยแม้แต่ปุ่มเดียว พอมี session จริง
// แล้วต้องมีทางออกจากระบบได้จริง (คอมพิวเตอร์ใช้ร่วมกันหลายคนในร้าน) — บันทึกเป็น judgment call
// ในหัวข้อ "รายการนอกเหนือจาก Folder Structure" ของ Stage 6 Deployment Report
import { useState, useRef, useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/browser'

const pageTitles = {
  '/dashboard': { title: 'Dashboard',             subtitle: 'ภาพรวมธุรกิจ' },
  '/customers': { title: 'ลูกค้า',                subtitle: 'Customer Management' },
  '/quotation': { title: 'ใบเสนอราคา',            subtitle: 'Quotation' },
  '/invoice':   { title: 'ใบแจ้งหนี้',            subtitle: 'Invoice' },
  '/receipt':   { title: 'ใบเสร็จ',               subtitle: 'Receipt' },
  '/joborder':  { title: 'ใบงาน',                 subtitle: 'Job Order' },
  '/joborder-legacy': { title: 'ใบงาน (ข้อมูลเดิม)', subtitle: 'Legacy — สำรองไว้ก่อน Cutover เท่านั้น' },
  '/production':{ title: 'ติดตามงาน',             subtitle: 'Production Tracking' },
  '/stock':     { title: 'สต๊อกวัตถุดิบ',          subtitle: 'Raw Material Stock' },
  '/stock-in':  { title: 'รับสินค้าเข้า',          subtitle: 'Stock In' },
  '/supplier':  { title: 'Supplier',               subtitle: 'จัดการซัพพลายเออร์' },
  '/finance':   { title: 'รายรับ-รายจ่าย',         subtitle: 'Finance' },
  '/taxdocs':   { title: 'เอกสารภาษี',             subtitle: 'Tax Documents' },
  '/cost':      { title: 'เปรียบเทียบต้นทุน',      subtitle: 'Cost Comparison' },
  '/excel':     { title: 'ดึงรายงาน Excel',         subtitle: 'Export Report' },
  '/settings/brands': { title: 'ตั้งค่า Brand',    subtitle: 'Settings' },
  '/settings/users':  { title: 'ผู้ใช้งาน',        subtitle: 'Settings' },
}

const ROLE_LABEL = {
  owner: 'Owner',
  admin: 'Admin',
  sales: 'ฝ่ายขาย',
  designer: 'ฝ่ายออกแบบ',
  production: 'ฝ่ายผลิต',
  accounting: 'ฝ่ายบัญชี',
}

export default function Topbar({ onMenuToggle, profile }) {
  const pathname = usePathname()
  const router = useRouter()
  const page = pageTitles[pathname] || { title: 'CSCREEN', subtitle: '' }

  const [menuOpen, setMenuOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    function onClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  async function handleLogout() {
    setLoggingOut(true)
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const displayName = profile?.full_name?.trim() || 'ผู้ใช้งาน'
  const roleLabel = ROLE_LABEL[profile?.role] || profile?.role || ''

  return (
    <header style={{
      background: '#fff',
      borderBottom: '1px solid var(--border)',
      padding: '0 20px',
      height: 58,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      position: 'sticky',
      top: 0,
      zIndex: 50,
      gap: 12,
    }}>

      {/* Left: hamburger (mobile) + title */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <button
          className="topbar-hamburger"
          onClick={onMenuToggle}
          style={{
            display: 'none',
            width: 36, height: 36,
            border: '1.5px solid var(--border)',
            borderRadius: 8,
            background: '#fff',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            cursor: 'pointer',
            flexShrink: 0,
            color: 'var(--text)',
          }}>
          ☰
        </button>

        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {page.title}
          </h1>
          {page.subtitle && (
            <p className="topbar-subtitle" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 1 }}>{page.subtitle}</p>
          )}
        </div>
      </div>

      {/* Right: user */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <button style={{ width: 36, height: 36, border: '1.5px solid var(--border)', borderRadius: 8, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, color: 'var(--text-muted)', position: 'relative', cursor: 'pointer' }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--primary)' }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)' }}>
          🔔
          <span style={{ position: 'absolute', top: 4, right: 4, width: 8, height: 8, background: 'var(--primary)', borderRadius: '50%', border: '2px solid #fff' }} />
        </button>

        {/* User + Logout menu */}
        <div ref={menuRef} style={{ position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}
            onClick={() => setMenuOpen(o => !o)}>
            <div style={{ width: 34, height: 34, background: 'var(--primary)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="topbar-username">
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', lineHeight: 1.2 }}>{displayName}</div>
              <div className="topbar-subtitle" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{roleLabel} · C-Screen</div>
            </div>
          </div>

          {menuOpen && (
            <div style={{
              position: 'absolute', right: 0, top: 46, background: '#fff',
              border: '1px solid var(--border)', borderRadius: 8, boxShadow: 'var(--shadow-md)',
              minWidth: 160, zIndex: 60, overflow: 'hidden',
            }}>
              <button
                onClick={handleLogout}
                disabled={loggingOut}
                className="btn-outline"
                style={{
                  width: '100%', textAlign: 'left', padding: '10px 14px', border: 'none',
                  background: 'transparent', fontSize: 13, color: 'var(--danger)',
                  cursor: loggingOut ? 'not-allowed' : 'pointer', opacity: loggingOut ? .6 : 1,
                }}>
                {loggingOut ? 'กำลังออกจากระบบ...' : '🚪 ออกจากระบบ'}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
