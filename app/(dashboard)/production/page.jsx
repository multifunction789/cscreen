'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { getWorkflowContext, listJobOrders, updateJobStatus } from '@/lib/actions/job-order.actions'
import { PRODUCTION_STATUS_OPTIONS } from '@/lib/jobOrderV2Ui'
import { STATUS_LABELS, deadlineState, isClosedJob, businessDate } from '@/lib/workflow.mjs'
import { fmtDate } from '@/lib/shop'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import ProductionCalendar from '@/components/production/ProductionCalendar'

export default function ProductionPage() {
  const [jobs, setJobs] = useState([])
  const [context, setContext] = useState({ role: '', assignees: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(null)
  const [search, setSearch] = useState('')
  const [person, setPerson] = useState('')
  const [filter, setFilter] = useState('active')
  const [view, setView] = useState('calendar')
  const load = useCallback(async () => {
    try {
      const [result, ctx] = await Promise.all([listJobOrders(), getWorkflowContext()])
      if (result.error || ctx.error) setError(result.error || ctx.error)
      else { setJobs(result.data || []); setContext(ctx.data); setError('') }
    } catch { setError('โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    let active = true
    Promise.all([listJobOrders(), getWorkflowContext()]).then(([result, ctx]) => {
      if (!active) return
      if (result.error || ctx.error) setError(result.error || ctx.error)
      else { setJobs(result.data || []); setContext(ctx.data) }
    }).catch(() => { if (active) setError('โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  async function move(job, status) {
    if (saving) return
    if (status === 'Delivered' && !window.confirm('ยืนยันส่งมอบงานแล้ว? ระบบจะปิดงานและล็อกการแก้ไข')) return
    setSaving(job.id); setError('')
    try {
      const result = await updateJobStatus(job.id, 'production_status', status, null, job.revision)
      if (result.error) setError(result.error)
      else setJobs(rows => rows.map(j => j.id === job.id ? { ...j, ...result.data } : j))
    } catch { setError('บันทึกไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุดก่อนลองใหม่') }
    finally { setSaving(null) }
  }
  const active = jobs.filter(j => !isClosedJob(j))
  const bySearchPerson = j => {
    if (person && (person === 'unassigned' ? j.assigned_to : j.assigned_to !== person)) return false
    return `${j.code} ${j.item_desc} ${j.customers?.name || ''}`.toLowerCase().includes(search.toLowerCase())
  }
  const filtered = jobs.filter(j => {
    if (filter === 'closed' ? !isClosedJob(j) : isClosedJob(j)) return false
    if (filter === 'overdue' && deadlineState(j) !== 'overdue') return false
    if (filter === 'missing' && j.due_date) return false
    if (filter === 'blocked' && !j.problem_note && j.job_status !== 'On Hold') return false
    return bySearchPerson(j)
  }).sort((a,b) => Number(b.is_urgent)-Number(a.is_urgent) || (a.due_date || '9999').localeCompare(b.due_date || '9999'))
  const canMove = ['owner','admin','production'].includes(context.role)
  const columns = filter === 'closed' ? ['Delivered', 'Cancelled'] : PRODUCTION_STATUS_OPTIONS.filter(s => s !== 'Delivered')

  const calendarPool = active.filter(bySearchPerson)
  const calendarJobs = calendarPool.filter(j => j.due_date)
  const missingDate = calendarPool.filter(j => !j.due_date).sort((a,b) => Number(b.is_urgent)-Number(a.is_urgent))

  return <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
    <div className="page-header"><div><h1>ติดตามงานผลิต</h1><p>ผู้รับผิดชอบ วันส่ง และสิ่งที่ต้องทำต่อในที่เดียว</p></div><button className="btn btn-outline" onClick={load} disabled={loading || !!saving}>โหลดข้อมูลล่าสุด</button></div>

    <div className="tabs">
      {[['calendar','📅 ปฏิทิน'],['list','📋 รายการ']].map(([v,l]) => <div key={v} className={`tab${view===v?' active':''}`} onClick={() => setView(v)}>{l}</div>)}
    </div>

    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}><input aria-label="ค้นหางาน" placeholder="ค้นหาเลขงาน ลูกค้า หรือรายละเอียด" value={search} onChange={e => setSearch(e.target.value)} /><select aria-label="ผู้รับผิดชอบ" value={person} onChange={e => setPerson(e.target.value)}><option value="">ผู้รับผิดชอบทุกคน</option><option value="unassigned">ยังไม่มอบหมาย</option>{context.assignees.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></div>

    {error && <p role="alert" className="card" style={{ padding: 16, color: 'var(--danger)' }}>{error}</p>}

    {loading ? <LoadingSpinner /> : view === 'calendar' ? (
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: '3 1 480px', minWidth: 0 }}>
          <ProductionCalendar jobs={calendarJobs} today={businessDate()} />
        </div>
        <aside className="card" style={{ flex: '1 1 240px', minWidth: 220, maxWidth: 300, padding: 14 }}>
          <h2 style={{ fontSize: 14, marginBottom: 10 }}>ยังไม่ระบุวันส่ง ({missingDate.length})</h2>
          {!missingDate.length && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>ไม่มีงานค้าง</p>}
          {missingDate.map(j => (
            <Link key={j.id} href={`/joborder/${j.id}`} className="card" style={{ display: 'block', padding: 10, marginBottom: 8, borderColor: 'var(--danger)' }}>
              <strong>{j.is_urgent ? '🔥 ' : ''}{j.code}</strong>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{j.customers?.name || 'ไม่ระบุลูกค้า'}</p>
            </Link>
          ))}
        </aside>
      </div>
    ) : (
      <>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[['active',`กำลังดำเนินการ ${active.length}`],['overdue',`เลยกำหนด ${active.filter(j => deadlineState(j) === 'overdue').length}`],['missing',`ยังไม่ระบุวันส่ง ${active.filter(j => !j.due_date).length}`],['blocked',`ติดขัด/พักงาน ${active.filter(j => j.problem_note || j.job_status === 'On Hold').length}`],['closed','งานปิดแล้ว']].map(([value,label]) => <button className={`btn ${filter === value ? 'btn-primary' : 'btn-outline'}`} key={value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(245px,1fr))', gap: 12 }}>
          {columns.map(status => {
            const rows = filtered.filter(j => status === 'Cancelled' ? j.job_status === 'Cancelled' : j.job_status !== 'Cancelled' && j.production_status === status)
            return <section className="card" key={status} style={{ padding: 12, background: 'var(--bg)' }}><h2 style={{ fontSize: 15 }}>{STATUS_LABELS[status]} · {rows.length}</h2>
              {!rows.length && <p style={{ color: 'var(--text-muted)', padding: 12 }}>ไม่มีงาน</p>}
              {rows.map(j => <article className="card" key={j.id} style={{ padding: 14, marginTop: 12, borderColor: deadlineState(j) === 'overdue' ? 'var(--danger)' : undefined }}>
                <Link href={`/joborder/${j.id}`} style={{ fontWeight: 800 }}>{j.is_urgent ? '🔥 ' : ''}{j.code}</Link>
                <p style={{ fontWeight: 700 }}>{j.customers?.name || 'ไม่ระบุลูกค้า'}</p><p>{j.item_desc}</p>
                <p>จำนวน {j.total_qty} · {context.assignees.find(p => p.id === j.assigned_to)?.full_name || 'ยังไม่มอบหมาย'}</p>
                <p style={{ color: !j.due_date || deadlineState(j) === 'overdue' ? 'var(--danger)' : 'var(--text-muted)' }}>ส่ง: {j.due_date ? fmtDate(j.due_date) : 'ยังไม่ระบุวันส่ง'}{deadlineState(j) === 'overdue' ? ' · เลยกำหนด' : ''}</p>
                <span className="badge badge-gray">{STATUS_LABELS[j.artwork_status]}</span>{j.job_status === 'On Hold' && <span className="badge badge-yellow">พักงาน</span>}
                <p><strong>ทำต่อ:</strong> {j.next_action || 'ยังไม่ระบุ'}</p>
                {j.problem_note && <p style={{ color: 'var(--danger)' }}>ติดขัด: {j.problem_note}</p>}
                {!isClosedJob(j) && <label>ขั้นตอนผลิต<select value={j.production_status} disabled={!canMove || !!saving || j.job_status === 'On Hold'} onChange={e => move(j,e.target.value)}>{PRODUCTION_STATUS_OPTIONS.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select></label>}
                <Link className="btn btn-outline btn-sm" href={`/joborder/${j.id}`} style={{ marginTop: 10 }}>เปิดใบงาน / แก้แผน</Link>
              </article>)}
            </section>
          })}
        </div>
      </>
    )}
  </div>
}
