'use client'
// components/production/ProductionCalendar.jsx — ปฏิทินติดตามงาน (เดือน/สัปดาห์)
// แสดงงานที่มี due_date (วันส่งงานให้ลูกค้า) เท่านั้น — งานที่ยังไม่ระบุวันส่งแสดงแยก
// เป็น side list ในหน้า production/page.jsx แทน (มาจากคำตอบผู้ใช้: ไม่ลงปฏิทินไม่ได้)
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { deadlineState } from '@/lib/workflow.mjs'
import { fmtDate } from '@/lib/shop'

const WEEKDAY_LABELS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function startOfWeek(d) { const x = new Date(d); x.setDate(x.getDate() - x.getDay()); x.setHours(0, 0, 0, 0); return x }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x }

function chipStyle(job) {
  const state = deadlineState(job)
  const blocked = !!job.problem_note || job.job_status === 'On Hold'
  if (state === 'overdue') return { background: '#FEE2E2', color: '#991B1B' }
  if (blocked) return { background: '#FEF3C7', color: '#92400E' }
  if (state === 'today') return { background: 'var(--primary-light)', color: 'var(--primary-dark)' }
  return { background: '#F3F4F6', color: '#374151' }
}

export default function ProductionCalendar({ jobs, today }) {
  const [mode, setMode] = useState('month') // 'month' | 'week'
  const [anchor, setAnchor] = useState(() => new Date())
  const [openDay, setOpenDay] = useState(null)

  const jobsByDate = useMemo(() => {
    const map = {}
    for (const j of jobs) {
      if (!j.due_date) continue
      ;(map[j.due_date] ||= []).push(j)
    }
    for (const key in map) map[key].sort((a, b) => Number(b.is_urgent) - Number(a.is_urgent))
    return map
  }, [jobs])

  const days = useMemo(() => {
    if (mode === 'week') {
      const start = startOfWeek(anchor)
      return Array.from({ length: 7 }, (_, i) => addDays(start, i))
    }
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    const gridStart = startOfWeek(first)
    return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  }, [mode, anchor])

  function shift(n) {
    setAnchor(d => mode === 'week' ? addDays(d, n * 7) : new Date(d.getFullYear(), d.getMonth() + n, 1))
  }

  const label = mode === 'week'
    ? `${fmtDate(toDateStr(days[0]))} – ${fmtDate(toDateStr(days[6]))}`
    : anchor.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })

  return <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => shift(-1)} aria-label="ก่อนหน้า">‹</button>
        <strong style={{ minWidth: 150, textAlign: 'center' }}>{label}</strong>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => shift(1)} aria-label="ถัดไป">›</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setAnchor(new Date())}>วันนี้</button>
      </div>
      <div className="tabs" style={{ marginBottom: 0, borderBottom: 'none' }}>
        {[['month', 'เดือน'], ['week', 'สัปดาห์']].map(([v, l]) => (
          <div key={v} className={`tab${mode === v ? ' active' : ''}`} onClick={() => setMode(v)}>{l}</div>
        ))}
      </div>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 6 }}>
      {WEEKDAY_LABELS.map(w => (
        <div key={w} style={{ textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{w}</div>
      ))}
      {days.map(d => {
        const dateStr = toDateStr(d)
        const inMonth = mode === 'week' || d.getMonth() === anchor.getMonth()
        const isToday = dateStr === today
        const dayJobs = jobsByDate[dateStr] || []
        const maxShown = mode === 'week' ? 6 : 3
        const shown = dayJobs.slice(0, maxShown)
        const extra = dayJobs.length - shown.length
        return <div key={dateStr} className="card" style={{
          minHeight: mode === 'week' ? 170 : 92, padding: 7, opacity: inMonth ? 1 : 0.4,
          background: isToday ? 'var(--primary-light)' : 'var(--card)',
          borderColor: isToday ? 'var(--primary)' : 'var(--border)',
          display: 'flex', flexDirection: 'column', gap: 4, overflow: 'hidden',
        }}>
          <span style={{ fontSize: 12, fontWeight: isToday ? 800 : 600, color: isToday ? 'var(--primary)' : 'var(--text)' }}>{d.getDate()}</span>
          {shown.map(j => (
            <Link key={j.id} href={`/joborder/${j.id}`} className="badge" style={{
              display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'left', ...chipStyle(j),
            }}>{j.is_urgent ? '🔥 ' : ''}{j.code} · {j.customers?.name || 'ไม่ระบุลูกค้า'}</Link>
          ))}
          {extra > 0 && (
            <button type="button" className="btn btn-outline btn-sm" style={{ padding: '2px 8px', fontSize: 11, alignSelf: 'flex-start' }} onClick={() => setOpenDay(dateStr)}>+{extra} เพิ่มเติม</button>
          )}
        </div>
      })}
    </div>

    {openDay && <DayDetailModal date={openDay} jobs={jobsByDate[openDay] || []} onClose={() => setOpenDay(null)} />}
  </div>
}

function DayDetailModal({ date, jobs, onClose }) {
  return <div className="no-print" style={{ position: 'fixed', inset: 0, zIndex: 1000, background: '#0008', display: 'grid', placeItems: 'center', padding: 20 }} onClick={onClose}>
    <div className="card" style={{ padding: 20, width: '100%', maxWidth: 420, maxHeight: '80vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
      <h2 style={{ fontSize: 16, marginBottom: 12 }}>งานวันที่ {fmtDate(date)} ({jobs.length})</h2>
      {jobs.map(j => (
        <Link key={j.id} href={`/joborder/${j.id}`} className="card" style={{ display: 'block', padding: 12, marginBottom: 8, borderColor: deadlineState(j) === 'overdue' ? 'var(--danger)' : undefined }}>
          <strong>{j.is_urgent ? '🔥 ' : ''}{j.code}</strong> · {j.customers?.name || 'ไม่ระบุลูกค้า'}
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{j.item_desc}</p>
        </Link>
      ))}
      <button type="button" className="btn btn-outline" style={{ marginTop: 4 }} onClick={onClose}>ปิด</button>
    </div>
  </div>
}
