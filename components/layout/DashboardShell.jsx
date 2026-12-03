'use client'
// components/layout/DashboardShell.jsx [NEW] — ย้ายมาจาก app/(dashboard)/layout.jsx เดิม
// ทั้งดุ้น (บั้งเดียวกัน, style เดียวกัน, พฤติกรรมเดิมทุกอย่าง) — ต่างกันแค่รับ `profile` prop
// เข้ามาส่งต่อให้ Topbar แสดงชื่อ/role จริงแทนของปลอมจาก localStorage เดิม
import { useState } from 'react'
import Sidebar from '@/components/layout/Sidebar'
import Topbar from '@/components/layout/Topbar'
import ErrorBoundary from '@/components/ErrorBoundary'

export default function DashboardShell({ children, profile }) {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg)' }}>

      {mobileOpen && (
        <div onClick={() => setMobileOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 99 }}
          className="mobile-overlay" />
      )}

      <Sidebar mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />

      <div className="main-content"
        style={{ marginLeft: 240, flex: 1, display: 'flex', flexDirection: 'column', minHeight: '100vh', transition: 'margin-left .3s' }}>
        <Topbar onMenuToggle={() => setMobileOpen(o => !o)} profile={profile} />
        <main style={{ flex: 1, padding: 24 }}>
          <ErrorBoundary>
            {children}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
