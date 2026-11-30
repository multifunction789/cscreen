'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useChatAlerts } from '@/components/inbox/ChatAlerts'
import { supabase } from '@/lib/supabase'

// slips waiting for accounting (0 for roles that cannot see them)
function usePendingSlips() {
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    const load = () => supabase.from('payment_submissions').select('id', { count: 'exact', head: true }).eq('status', 'pending')
      .then(({ count }) => { if (live) setN(count || 0) }, () => {})
    load()
    const t = setInterval(load, 60000)
    return () => { live = false; clearInterval(t) }
  }, [])
  return n
}

const navItems = [
  { group: 'หลัก / Main', items: [
    { href: '/dashboard', icon: '📊', label: 'Dashboard' },
  ]},
  { group: 'การขาย / Sales', items: [
    { href: '/inbox',     icon: '💬', label: 'แชทลูกค้า' },
    { href: '/sales',     icon: '💼', label: 'งานขาย' },
    { href: '/sales/dashboard', icon: '📈', label: 'แดชบอร์ดการขาย' },
    { href: '/customers', icon: '👥', label: 'ลูกค้า (Customer)' },
    { href: '/quotation', icon: '📋', label: 'ใบเสนอราคา' },
    { href: '/invoice',   icon: '📄', label: 'ใบแจ้งหนี้ (Invoice)' },
    { href: '/receipt',   icon: '🧾', label: 'ใบเสร็จ (Receipt)' },
  ]},
  { group: 'การผลิต / Production', items: [
    { href: '/joborder',   icon: '📝', label: 'ใบงาน (Job Order)' },
    { href: '/production', icon: '🖨️', label: 'ติดตามงาน' },
  ]},
  { group: 'คลังสินค้า / Stock', items: [
    { href: '/stock',    icon: '📦', label: 'สต๊อกวัตถุดิบ' },
    { href: '/stock-in', icon: '📥', label: 'รับสินค้าเข้า' },
    { href: '/supplier', icon: '🏢', label: 'Supplier' },
  ]},
  { group: 'การเงิน / Finance', items: [
    { href: '/payments', icon: '✅', label: 'ตรวจรับเงิน' },
    { href: '/purchase', icon: '🛒', label: 'จัดซื้อ / ค่าใช้จ่าย' },
    { href: '/finance',  icon: '💰', label: 'รายรับ-รายจ่าย' },
    { href: '/taxdocs',  icon: '📑', label: 'เอกสารภาษี / Tax Docs' },
  ]},
  { group: 'เครื่องมือ / Tools', items: [
    { href: '/report', icon: '📈', label: 'รายงานรายเดือน' },
    { href: '/cost',   icon: '🧮', label: 'เปรียบเทียบต้นทุน' },
    { href: '/excel',  icon: '📊', label: 'ดึงรายงาน Excel' },
  ]},
]

export default function Sidebar({ mobileOpen = false, onMobileClose = () => {}, collapsed = false, onToggleCollapse = () => {} }) {
  const pathname = usePathname()
  const { unread } = useChatAlerts()
  const slips = usePendingSlips()
  const badge = href => (href === '/inbox' ? unread : href === '/payments' ? slips : 0)
  const isActive = href => pathname === href || (href !== '/sales' && pathname.startsWith(href + '/'))

  return (
    <aside
      className={`sidebar${mobileOpen ? ' mobile-open' : ''}${collapsed ? ' collapsed' : ''}`}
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
      <div style={{ padding: collapsed ? '20px 12px 16px' : '20px 20px 16px', borderBottom: '1px solid #2A2A2A', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div style={{ width: 36, height: 36, borderRadius: 9, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <img src="/cstyle-mark.png" alt="C Style Apparel" style={{ width: 28, height: 28, objectFit: 'contain' }} />
        </div>
        {!collapsed && (
          <div style={{ overflow: 'hidden', whiteSpace: 'nowrap', flex: 1 }}>
            <div style={{ color: '#fff', fontWeight: 700, fontSize: 17, letterSpacing: .5 }}>CSCREEN</div>
            <div style={{ color: '#888', fontSize: 10 }}>Screen Printing ERP</div>
          </div>
        )}
        {/* ปุ่มปิดเมนู — มือถือเท่านั้น */}
        <button className="sidebar-close-btn" onClick={onMobileClose} aria-label="ปิดเมนู"
          style={{ display: 'none', background: 'transparent', border: 'none', color: '#999', fontSize: 22, lineHeight: 1, padding: 4 }}>×</button>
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
            {group.items.map((item) => (
              <Link key={item.href} href={item.href} onClick={onMobileClose}
                className={`nav-link${isActive(item.href) ? ' active' : ''}`}
                title={collapsed ? item.label : undefined}
                aria-current={isActive(item.href) ? 'page' : undefined}>
                <span className="nav-icon" style={{ position: 'relative' }}>{item.icon}
                  {badge(item.href) > 0 && collapsed && <span className="nav-badge dot" aria-hidden="true" />}
                </span>
                {!collapsed && <span style={{ flex: 1 }}>{item.label}</span>}
                {!collapsed && badge(item.href) > 0 && <span className="nav-badge" aria-label={item.href === '/inbox' ? `ยังไม่อ่าน ${unread}` : `รอตรวจ ${slips}`}>{badge(item.href) > 99 ? '99+' : badge(item.href)}</span>}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      {/* Collapse button — desktop only */}
      <button onClick={onToggleCollapse}
        className="sidebar-collapse-btn nav-link"
        style={{ width: '100%', background: 'transparent', fontSize: 12, border: 'none', borderTop: '1px solid #2A2A2A', color: '#888', flexShrink: 0 }}>
        <span className="nav-icon" style={{ fontSize: 12, transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform .3s' }}>◀</span>
        {!collapsed && <span>ย่อเมนู</span>}
      </button>
    </aside>
  )
}
