'use client'
// app/(dashboard)/joborder/page.jsx — Stage 7 Cutover: นี่คือโค้ดที่เดิมอยู่ที่ /joborder-v2
// (สร้างใน Stage 6 เป็น parallel route) ย้ายมาเป็น /joborder หลักแล้วตาม Spec section 6
// ขั้นที่ 8 ("สลับ route หลัก /joborder ให้ชี้ไป Job Order V2 จริง") — โค้ด UI เดิม (83KB) ที่เคย
// อยู่ตรงนี้ถูกย้ายไปเก็บสำรองที่ /joborder-legacy แล้ว (ดู Stage 7 Deployment Report หัวข้อ 2)
import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { STATUS_LABELS, deadlineState } from '@/lib/workflow.mjs'
import { listJobOrders } from '@/lib/actions/job-order.actions'
import { fmtDate } from '@/lib/shop'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import {
  JOB_STATUS_OPTIONS, JOB_STATUS_BADGE, PRODUCTION_STATUS_BADGE, ARTWORK_STATUS_BADGE,
} from '@/lib/jobOrderV2Ui'

export default function JobOrderV2ListPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [jobStatus, setJobStatus] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await listJobOrders({
      search: search || undefined,
      jobStatus: jobStatus || undefined,
    })
    if (error) setError(error)
    else { setRows(data || []); setError('') }
    setLoading(false)
  }, [search, jobStatus])

  useEffect(() => { load() }, [load])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>ใบงาน (Job Order)</h1>
          <p>ดูผู้รับผิดชอบ กำหนดส่ง และความคืบหน้าของทุกงาน</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}><Link href="/invoice" className="btn btn-primary">สร้างจากใบแจ้งหนี้</Link><Link href="/joborder/new" className="btn btn-outline">+ เปิดงานก่อนออกบิล</Link></div>
      </div>

      <div className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          placeholder="ค้นหารหัสงาน / รายละเอียด..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: 1, minWidth: 200 }}
        />
        <select value={jobStatus} onChange={(e) => setJobStatus(e.target.value)} style={{ minWidth: 160 }}>
          <option value="">ทุกสถานะ Job</option>
          {JOB_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{STATUS_LABELS[s] || s}</option>)}
        </select>
      </div>

      {error && (
        <div className="card" style={{ padding: 16, marginBottom: 16, borderColor: 'var(--danger)', color: 'var(--danger)' }}>
          ⚠️ {error}
        </div>
      )}

      {loading ? (
        <LoadingSpinner text="กำลังโหลดรายการใบงาน..." />
      ) : rows.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
          ไม่พบใบงานตามตัวกรอง — สร้างจากใบแจ้งหนี้ หรือเปิดงานก่อนออกบิลได้
        </div>
      ) : (
        <>
          {/* Desktop: table */}
          <div className="jo-table card" style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>รหัสงาน</th>
                  <th>ลูกค้า</th>
                  <th>รายละเอียด / สิ่งที่ต้องทำต่อ</th>
                  <th>จำนวนรวม</th>
                  <th>Job</th>
                  <th>Artwork</th>
                  <th>Production</th>
                  <th>กำหนดส่ง</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((j) => (
                  <tr key={j.id} style={{ background: deadlineState(j) === 'overdue' ? '#fff1f2' : undefined }}>
                    <td style={{ fontWeight: 700 }}>
                      {j.is_urgent && <span title="ด่วน" style={{ marginRight: 4 }}>🔥</span>}
                      {j.code}
                      {j.legacy_marker === 'size_matrix' && (
                        <span className="badge badge-gray" title="งานเก่าก่อน Cutover — เปิดดูได้อย่างเดียว" style={{ marginLeft: 6, fontSize: 10.5 }}>ข้อมูลเดิม</span>
                      )}
                    </td>
                    <td>{j.customers?.name || '-'}</td>
                    <td style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.item_desc}<small style={{ display: 'block' }}>{j.next_action || 'ยังไม่ระบุขั้นถัดไป'}</small>{j.problem_note && <small style={{ color: 'var(--danger)' }}>ติดขัด: {j.problem_note}</small>}</td>
                    <td>{j.total_qty ?? 0}</td>
                    <td><span className={JOB_STATUS_BADGE[j.job_status] || 'badge badge-gray'}>{STATUS_LABELS[j.job_status] || j.job_status}</span></td>
                    <td><span className={ARTWORK_STATUS_BADGE[j.artwork_status] || 'badge badge-gray'}>{STATUS_LABELS[j.artwork_status] || j.artwork_status}</span></td>
                    <td><span className={PRODUCTION_STATUS_BADGE[j.production_status] || 'badge badge-gray'}>{STATUS_LABELS[j.production_status] || j.production_status}</span></td>
                    <td>{j.due_date ? fmtDate(j.due_date) : 'ยังไม่ระบุวันส่ง'}</td>
                    <td><Link href={`/joborder/${j.id}`} className="btn btn-outline btn-sm">เปิดดู</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: cards */}
          <div className="jo-cards" style={{ display: 'none', flexDirection: 'column', gap: 10 }}>
            {rows.map((j) => (
              <Link key={j.id} href={`/joborder/${j.id}`} className="card"
                style={{ padding: 14, display: 'block', textDecoration: 'none', color: 'inherit' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontWeight: 700 }}>
                    {j.is_urgent ? '🔥 ' : ''}{j.code}
                    {j.legacy_marker === 'size_matrix' && (
                      <span className="badge badge-gray" style={{ marginLeft: 6, fontSize: 10.5 }}>ข้อมูลเดิม</span>
                    )}
                  </span>
                  <span className={JOB_STATUS_BADGE[j.job_status] || 'badge badge-gray'}>{STATUS_LABELS[j.job_status] || j.job_status}</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text)', marginBottom: 4 }}>{j.customers?.name || '-'}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 8 }}>{j.item_desc}</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className={ARTWORK_STATUS_BADGE[j.artwork_status] || 'badge badge-gray'}>{STATUS_LABELS[j.artwork_status] || j.artwork_status}</span>
                  <span className={PRODUCTION_STATUS_BADGE[j.production_status] || 'badge badge-gray'}>{STATUS_LABELS[j.production_status] || j.production_status}</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 8 }}>
                  จำนวนรวม {j.total_qty ?? 0} · กำหนดส่ง {j.due_date ? fmtDate(j.due_date) : 'ยังไม่ระบุวันส่ง'}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}

      <style>{`
        @media (max-width: 768px) {
          .jo-table { display: none !important; }
          .jo-cards { display: flex !important; }
        }
      `}</style>
    </div>
  )
}
