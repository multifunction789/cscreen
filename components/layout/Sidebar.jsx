'use client'
// components/layout/Sidebar.jsx [MODIFY]
// Stage 6: เพิ่มกลุ่มเมนูใหม่ "ผู้ดูแลระบบ / Admin" ชี้ /settings/brands, /settings/users
// (บันทึกเป็น judgment call ในหัวข้อ "รายการนอกเหนือจาก Folder Structure" ของ Stage 6 Report)
// Stage 7 (Cutover): เอาลิงก์คู่ขนาน "ใบงาน V2 🆕" ออก — /joborder ตอนนี้ชี้ไปโค้ด V2 แล้วโดยตรง
// (ของเดิมย้ายไป /joborder-legacy เป็นข้อมูลสำรอง ไม่ใส่ไว้ใน nav เพราะไม่ใช่หน้าที่ใช้งานประจำวันอีกต่อไป
// เข้าได้เฉพาะพิมพ์ URL ตรง ๆ กรณีฉุกเฉินเท่านั้น — ดู Stage 7 Deployment Report)
import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const navItems = [
  { group: 'หลัก / Main', items: [
    { href: '/dashboard', icon: '📊', label: 'Dashboard' },
  ]},
  { group: 'การขาย / Sales', items: [
    { href: '/customers', icon: '👥', label: 'ลูกค้า (Customer)' },
    { href: '/quotation', icon: '📋', label: 'ใบเสนอราคา' },
    { href: '/invoice',   icon: '📄', label: 'ใบแจ้งหนี้ (Invoice)' },
    { href: '/receipt',   icon: '🧾', label: 'ใบเสร็จ (Receipt)' },
  ]},
  { group: 'การผลิต / Production', items: [
    { href: '/joborder',    icon: '📝', label: 'ใบงาน (Job Order)' },
    { href: '/production',  icon: '🖨️', label: 'ติดตามงาน' },
  ]},
  { group: 'คลังสินค้า / Stock', items: [
    { href: '/stock',    icon: '📦', label: 'สต๊อกวัตถุดิบ' },
    { href: '/stock-in', icon: '📥', label: 'รับสินค้าเข้า' },
    { href: '/supplier', icon: '🏢', label: 'Supplier' },
  ]},
  { group: 'การเงิน / Finance', items: [
    { href: '/finance',  icon: '💰', label: 'รายรับ-รายจ่าย' },
    { href: '/taxdocs',  icon: '📑', label: 'เอกสารภาษี / Tax Docs' },
  ]},
  { group: 'เครื่องมือ / Tools', items: [
    { href: '/report', icon: '📈', label: 'รายงานรายเดือน' },
    { href: '/cost',   icon: '🧮', label: 'เปรียบเทียบต้นทุน' },
    { href: '/excel',  icon: '📊', label: 'ดึงรายงาน Excel' },
  ]},
  { group: 'ผู้ดูแลระบบ / Admin', items: [
    { href: '/settings/brands', icon: '🏷️', label: 'ตั้งค่า Brand' },
    { href: '/settings/users',  icon: '🔐', label: 'ผู้ใช้งาน & สิทธิ์' },
  ]},
]

export default function Sidebar({ mobileOpen = false, onMobileClose = () => {} }) {
  const pathname  = usePathname()
  const [collapsed, setCollapsed] = useState(false)

  function handleNavClick() {
    onMobileClose()
  }

  return (
    <aside
      className={`sidebar${mobileOpen ? ' mobile-open' : ''}`}
      style={{
        width: collapsed ? 60 : 240,
        background: 'var(--sidebar-bg)',
        position: 'fixed',
        top: 0, left: 0,
        height: '100vh',
        zIndex: 100,
        display: 'flex',
        flexDirection: 'column',
        transition: 'width .3s, transform .3s',
        overflow: 'hidden',
      }}>

      {/* Logo */}
      <div style={{ padding: '20px 20px 16px', borderBottom: '1px solid #2A2A2A', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <img src="/cscreen-logo.png" alt="C-Screen" style={{ width: 36, height: 36, objectFit: 'contain', flexShrink: 0 }} />
        {!collapsed && (
          <div style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}>
            <div style={{ color: '#fff', fontWeight: 700, fontSize: 17, letterSpacing: .5 }}>CSCREEN</div>
            <div style={{ color: '#888', fontSize: 10 }}>Screen Printing ERP</div>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, overflowY: 'auto', padding: '12px 0' }}>
        {navItems.map((group) => (
          <div key={group.group}>
            {!collapsed && (
              <div style={{ fontSize: 10, fontWeight: 600, color: '#555', textTransform: 'uppercase', letterSpacing: 1, padding: '14px 20px 6px' }}>
                {group.group}
              </div>
            )}
            {group.items.map((item) => {
              const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href + '/'))
              return (
                <Link key={item.href} href={item.href} onClick={handleNavClick}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: collapsed ? '12px 0' : '11px 20px',
                    justifyContent: collapsed ? 'center' : 'flex-start',
                    color: active ? '#fff' : 'var(--sidebar-text)',
                    background: active ? '#2A0505' : 'transparent',
                    borderLeft: active ? '3px solid var(--primary)' : '3px solid transparent',
                    fontSize: 13.5, textDecoration: 'none',
                    transition: 'background .15s, color .15s',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={e => { if (!active) { e.currentTarget.style.background = '#2A2A2A'; e.currentTarget.style.color = '#fff' } }}
                  onMouseLeave={e => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sidebar-text)' } }}
                >
                  <span style={{ fontSize: 17, width: 22, textAlign: 'center', flexShrink: 0 }}>{item.icon}</span>
                  {!collapsed && <span style={{ flex: 1, fontWeight: active ? 600 : 400 }}>{item.label}</span>}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Collapse button — desktop only */}
      <button onClick={() => setCollapsed(!collapsed)}
        className="sidebar-collapse-btn"
        style={{ width: '100%', padding: '12px 0', background: 'transparent', color: '#666', fontSize: 12, border: 'none', borderTop: '1px solid #2A2A2A', display: 'flex', alignItems: 'center', gap: 8, paddingLeft: collapsed ? 0 : 20, justifyContent: collapsed ? 'center' : 'flex-start', cursor: 'pointer', transition: 'background .15s, color .15s', flexShrink: 0 }}
        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,.05)'; e.currentTarget.style.color = '#fff' }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#666' }}
      >
        <span style={{ display: 'inline-block', transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform .3s' }}>◀</span>
        {!collapsed && <span>ย่อเมนู</span>}
      </button>
    </aside>
  )
}
