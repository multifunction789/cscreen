'use client'
// components/joborder-v2/JobOrderDetail.jsx [NEW] — ใช้กับ
// app/(dashboard)/joborder-v2/[id]/page.jsx ตาม Spec Folder Structure: "Job Order Detail:
// Tab Overview/Product-Size/Artwork/Files/Activity"
//
// ขอบเขต Stage 6 (judgment call — บันทึกใน Deployment Report): Spec section 2 หัวข้อ
// "การตัดสินใจสำคัญ 1 จุด" ระบุตรง ๆ ว่า "UI ที่ใช้ปุ่ม/Kanban เปลี่ยน ขั้นตอนผลิต,
// ปุ่มอนุมัติ Artwork, และ Calendar ยังไม่ทำใน 1B — ส่วนนั้นเป็นของ Phase 1C" แต่ Test #27–29
// (ซึ่งอยู่ในขอบเขตที่ Stage 6 ต้องผ่านตาม section 8) ต้องพิสูจน์ว่า updateJobStatus() ทำงานถูกต้อง
// จึงใช้ <select> ธรรมดา (ไม่ใช่ Kanban/ปุ่มอนุมัติสวยงาม) เปลี่ยนแต่ละ status field ในหน้านี้ —
// พอสำหรับทดสอบ Test #27–29 แต่ยังไม่ใช่ UX เต็มรูปแบบที่วางแผนไว้ใน Phase 1C
import JobItemsEditor from './JobItemsEditor'
import JobPlanEditor from './JobPlanEditor'
import { STATUS_LABELS, invoiceSourceChanged } from '@/lib/workflow.mjs'
import { useState, useTransition } from 'react'
import { updateJobStatus, getJobOrder, promoteLegacyJob } from '@/lib/actions/job-order.actions'
import { uploadJobFile } from '@/lib/actions/job-file.actions'
import { uploadFileClient } from '@/lib/driveClient'
import { fmtDate } from '@/lib/shop'
import {
  JOB_STATUS_OPTIONS, PAYMENT_STATUS_OPTIONS, ARTWORK_STATUS_OPTIONS, PRODUCTION_STATUS_OPTIONS,
  JOB_STATUS_BADGE, PAYMENT_STATUS_BADGE, ARTWORK_STATUS_BADGE, PRODUCTION_STATUS_BADGE,
  FILE_TYPE_LABEL,
} from '@/lib/jobOrderV2Ui'

const TABS = [
  { key: 'overview', label: 'ภาพรวม' },
  { key: 'items', label: 'สินค้า/ไซส์' },
  { key: 'artwork', label: 'งานออกแบบ' },
  { key: 'files', label: 'ไฟล์แนบ' },
  { key: 'activity', label: 'ประวัติ' },
]

const LOCKED = ['Cancelled', 'Completed']

function money(n) {
  return (n ?? 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function JobOrderDetail({ initialJob, currentRole }) {
  const [job, setJob] = useState(initialJob)
  const [tab, setTab] = useState('overview')
  const [isPending, startTransition] = useTransition()
  const [banner, setBanner] = useState(null) // { type: 'error'|'success', text }

  const locked = LOCKED.includes(job.job_status)
  // Stage 7 Cutover — Legacy Snapshot detection (Spec section 6 ขั้นที่ 9 / Test #35):
  // job_orders.items (jsonb) แบบ { type:'size_matrix', rows, sizes, ... } เป็นรูปแบบที่มีแค่
  // หน้า Job Order เดิม (/joborder-legacy) เขียนเท่านั้น — createQuickJob()/confirm_quotation_to_job()
  // ของ V2 ไม่เคยตั้งค่าคอลัมน์นี้เลย ดังนั้นการเจอ type==='size_matrix' คือหลักฐานที่เชื่อถือได้ว่า
  // Job นี้ถูกสร้างก่อน Cutover ผ่านหน้าเดิม — ต้องแสดงแบบอ่านอย่างเดียวเสมอ (ไม่ผูกกับ job_status)
  const isLegacy = !!(job.items && job.items.type === 'size_matrix')

  function applyPatch(patch) {
    setJob((j) => ({ ...j, ...patch }))
  }

  function handleStatusChange(field, value) {
    setBanner(null)
    startTransition(async () => {
      const { data, error } = await updateJobStatus(job.id, field, value, null, job.revision)
      if (error) {
        setBanner({ type: 'error', text: error })
      } else {
        applyPatch(data)
        const fresh = await getJobOrder(job.id)
        if (fresh.data) setJob(fresh.data)
        setBanner({ type: 'success', text: 'บันทึกสำเร็จ' })
      }
    })
  }

  function promote() {
    if (!window.confirm('เปิดแก้ไขรายการด้วยฟอร์มใหม่ โดยเก็บรายการและไฟล์เดิมไว้ตรวจย้อนหลัง?')) return
    startTransition(async()=>{
      const result=await promoteLegacyJob(job.id,job.revision)
      if(result.error)setBanner({type:'error',text:result.error})
      else setJob(result.data)
    })
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{job.is_urgent ? '🔥 ' : ''}{job.code}</h1>
          <p>{job.customers?.name || '-'} · {job.item_desc}</p>
        </div>
        <span className={JOB_STATUS_BADGE[job.job_status] || 'badge badge-gray'}>{STATUS_LABELS[job.job_status] || job.job_status}</span>
      </div>

      {isLegacy && (
        <div className="card" style={{ padding: '10px 16px', marginBottom: 16, background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', fontSize: 13 }}>
          📦 งานนี้มีข้อมูลจากระบบเดิม ดูรายการและไฟล์เดิมได้ในแท็บสินค้า/ไซส์
          ส่วนแผนงาน ผู้รับผิดชอบ และสถานะที่ยังไม่ปิดงานอัปเดตได้ด้านล่าง
        </div>
      )}

      {invoiceSourceChanged(job) && <p role="alert" className="card" style={{ padding: 16, background: '#FFFBEB', color: '#92400E' }}>ใบแจ้งหนี้ต้นทางมีรายการเปลี่ยนจากตอนเปิดงาน กรุณาตรวจเทียบก่อนผลิต ระบบยังเก็บสเปกใบงานเดิมเพื่อไม่ให้คำสั่งผลิตเปลี่ยนโดยไม่ทราบ</p>}

      {locked && (
        <div className="card" style={{ padding: '10px 16px', marginBottom: 16, background: '#F3F4F6', color: 'var(--text-muted)', fontSize: 13 }}>
          🔒 Job นี้อยู่ในสถานะ &ldquo;{job.job_status}&rdquo; แล้ว — แก้ไขสถานะเพิ่มเติมไม่ได้ 
        </div>
      )}

      {banner && (
        <div className="card" style={{
          padding: '10px 16px', marginBottom: 16,
          color: banner.type === 'error' ? 'var(--danger)' : 'var(--success)',
          borderColor: banner.type === 'error' ? 'var(--danger)' : 'var(--success)',
        }}>
          {banner.type === 'error' ? '⚠️ ' : '✅ '}{banner.text}
        </div>
      )}

      <div className="tabs">
        {TABS.map((t) => (
          <div key={t.key} className={`tab${tab === t.key ? ' active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
          </div>
        ))}
      </div>

      {tab === 'overview' && (
        <><JobPlanEditor key={job.revision} job={job} role={currentRole} locked={locked} onSaved={setJob} /><OverviewTab job={job} role={currentRole} locked={locked} isPending={isPending} onStatusChange={handleStatusChange} /></>
      )}
      {tab === 'items' && (
        isLegacy
          ? <>{!locked && ['owner','admin','sales','designer'].includes(currentRole) && <button className="btn btn-primary" disabled={isPending} onClick={promote}>เปิดแก้ไขรายการด้วยฟอร์มใหม่</button>}<LegacyItemsSnapshot job={job} /></>
          : <JobItemsEditor job={job} locked={locked || !['owner','admin','sales','designer'].includes(currentRole)} onSaved={setJob} />
      )}
      {tab === 'items' && job.legacy_snapshot && <details style={{marginTop:20}}><summary>ดูรายการและไฟล์เดิมก่อนปรับฟอร์ม</summary><LegacyItemsSnapshot job={{...job,items:job.legacy_snapshot}} /></details>}
      {tab === 'artwork' && (
        <ArtworkTab job={job} locked={locked || !['owner','admin','designer'].includes(currentRole)} isPending={isPending} onStatusChange={handleStatusChange} />
      )}
      {tab === 'files' && (
        <FilesTab job={job} onFileAdded={(f) => applyPatch({ job_files: [f, ...(job.job_files || [])] })} />
      )}
      {tab === 'activity' && <ActivityTab job={job} />}
    </div>
  )
}

function StatusSelect({ label, value, options, badgeMap, disabled, onChange }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>{label}</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} style={{ minWidth: 180 }}>
          {options.map((o) => <option key={o} value={o}>{STATUS_LABELS[o] || o}</option>)}
        </select>
        <span className={badgeMap[value] || 'badge badge-gray'}>{STATUS_LABELS[value] || value}</span>
      </div>
    </div>
  )
}

function OverviewTab({ job, role, locked, isPending, onStatusChange }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 16 }}>
      <div className="card" style={{ padding: 18 }}>
        <SectionTitle>ข้อมูลลูกค้า / งาน</SectionTitle>
        <InfoRow label="ลูกค้า" value={job.customers?.name} />
        <InfoRow label="เบอร์โทร" value={job.customers?.phone} />
        <InfoRow label="Brand" value={job.brands?.name || '(ไม่ระบุ)'} />
        <InfoRow label="กำหนดส่ง" value={job.due_date ? fmtDate(job.due_date) : '-'} />
        <InfoRow label="เอกสารต้นทาง" value={job.invoices?.code || (job.quotation_id ? 'ใบเสนอราคา' : 'เปิดงานโดยตรง')} />
        <InfoRow label="ผู้สร้าง" value={job.created_by_profile?.full_name || '-'} />
        <InfoRow label="ผู้รับผิดชอบ" value={job.assigned_profile?.full_name || '(ยังไม่มอบหมาย)'} />
      </div>

      <div className="card" style={{ padding: 18 }}>
        <SectionTitle>สถานะงาน</SectionTitle>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <StatusSelect label="สถานะงาน" value={job.job_status} options={JOB_STATUS_OPTIONS}
            badgeMap={JOB_STATUS_BADGE} disabled={locked || isPending || !['owner','admin'].includes(role)}
            onChange={(v) => onStatusChange('job_status', v)} />
          <StatusSelect label="สถานะรับเงิน" value={job.payment_status} options={PAYMENT_STATUS_OPTIONS}
            badgeMap={PAYMENT_STATUS_BADGE} disabled={true}
            onChange={(v) => onStatusChange('payment_status', v)} />
          <StatusSelect label="ขั้นตอนผลิต" value={job.production_status} options={PRODUCTION_STATUS_OPTIONS}
            badgeMap={PRODUCTION_STATUS_BADGE} disabled={locked || isPending || !['owner','admin','production'].includes(role)}
            onChange={(v) => onStatusChange('production_status', v)} />
        </div>
      </div>

      {(job.sales_total != null) && (
        <div className="card" style={{ padding: 18, gridColumn: '1 / -1' }}>
          <SectionTitle>ยอดตามเอกสารเมื่อรับงาน</SectionTitle>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, fontSize: 13.5 }}>
            <InfoRow label="ยอดก่อนหักส่วนลด" value={money(job.sales_subtotal) + ' บาท'} />
            <InfoRow label="ส่วนลด" value={money(job.discount) + ' บาท'} />
            <InfoRow label="ยอดหลังส่วนลด (Ex VAT)" value={money(job.sales_amount) + ' บาท'} />
            <InfoRow label="ยอดรวมสุทธิ (รวม VAT)" value={money(job.sales_total) + ' บาท'} bold />
          </div>
        </div>
      )}

    </div>
  )
}

function ArtworkTab({ job, locked, isPending, onStatusChange }) {
  const artworkFiles = (job.job_files || []).filter((f) => f.file_type === 'artwork' || f.file_type === 'mockup')
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 16 }}>
      <div className="card" style={{ padding: 18 }}>
        <SectionTitle>สถานะงานออกแบบ</SectionTitle>
        <StatusSelect label="สถานะแบบ" value={job.artwork_status} options={ARTWORK_STATUS_OPTIONS}
          badgeMap={ARTWORK_STATUS_BADGE} disabled={locked || isPending}
          onChange={(v) => onStatusChange('artwork_status', v)} />
        <div style={{ marginTop: 14 }}>
          <InfoRow label="กำหนดส่งงานออกแบบ" value={job.artwork_due_date ? fmtDate(job.artwork_due_date) : '(ยังไม่ตั้ง)'} />
          <InfoRow label="ปัญหา/หมายเหตุ" value={job.problem_note || '-'} />
        </div>
        <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 10 }}>
          แก้กำหนดส่งและปัญหาที่แท็บภาพรวม ยืนยันอนุมัติแบบเมื่อได้ตรวจสอบกับลูกค้าแล้ว
        </p>
      </div>
      <div className="card" style={{ padding: 18 }}>
        <SectionTitle>ไฟล์งานออกแบบ / Mockup</SectionTitle>
        {artworkFiles.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>ยังไม่มีไฟล์ — แนบได้จากแท็บ &ldquo;ไฟล์แนบ&rdquo;</p>
        ) : (
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {artworkFiles.map((f) => (
              <li key={f.id}>
                <a href={f.url} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)', fontSize: 13 }}>
                  {FILE_TYPE_LABEL[f.file_type] || f.file_type} — {f.file_name}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

// Stage 7 — Legacy Snapshot (Spec Test #35): อ่านค่าจาก job_orders.items (jsonb เดิม)
// รูปแบบเดียวกับที่หน้า /joborder-legacy เขียนไว้ทุกประการ (ยืนยันจากโค้ดจริง readMatrix() /
// normalizeQc() / normalizeRefImages() ในไฟล์นั้น) — แสดงผลอ่านอย่างเดียวเท่านั้น ไม่มีปุ่มแก้ไข/บันทึก
const LEGACY_FINISH_LABELS = { front: 'มุมตรง', back: 'มุมหลัง', side: 'มุมข้าง', group: 'รูปรวม' }

function legacyRowTotal(qtys) {
  return Object.values(qtys || {}).reduce((s, v) => s + (parseInt(v) || 0), 0)
}

function legacyNormalizeQc(raw) {
  if (!raw) return []
  if (Array.isArray(raw)) return raw.filter((p) => p?.url)
  return Object.entries(raw)
    .filter(([, v]) => v)
    .map(([k, url]) => ({ url, label: LEGACY_FINISH_LABELS[k] || k }))
}

function legacyNormalizeRefImages(job) {
  const arr = job.items?.reference_images
  if (Array.isArray(arr) && arr.length) return arr.filter(Boolean)
  const single = job.items?.reference_url
  return single ? [single] : []
}

function LegacyImageGallery({ title, urls }) {
  if (!urls || urls.length === 0) return null
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>{title}</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {urls.map((u, i) => (
          <a key={i} href={u} target="_blank" rel="noreferrer" style={{ display: 'block' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt={`${title} ${i + 1}`} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
          </a>
        ))}
      </div>
    </div>
  )
}

function LegacyItemsSnapshot({ job }) {
  const it = job.items || {}
  const sizes = (it.sizes && it.sizes.length ? it.sizes : DEFAULT_SIZES).filter((s) => s !== 'XXL')
  const rows = it.rows || []
  const mockupImages = Array.isArray(it.mockup_images) ? it.mockup_images.filter(Boolean) : (it.mockup_url ? [it.mockup_url] : [])
  const artworkImages = Array.isArray(it.artwork_images) ? it.artwork_images.filter(Boolean) : (job.image_url ? [job.image_url] : [])
  const finishPhotos = legacyNormalizeQc(it.finish_photos)
  const referenceImages = legacyNormalizeRefImages(job)
  const grand = rows.reduce((s, r) => s + legacyRowTotal(r.qtys), 0)
  const dd = job.design_detail || {}
  const ddRows = [
    { label: 'ขนาดลาย', value: dd.size },
    { label: 'ตำแหน่ง', value: dd.position },
    { label: 'จำนวนสี', value: dd.color_count },
    { label: 'เทคนิค', value: dd.technique },
    { label: 'พิเศษ', value: dd.special },
  ].filter((r) => r.value)

  return (
    <div className="card" style={{ padding: 18 }}>
      <SectionTitle>รายการสินค้า / Size Matrix (ข้อมูลเดิม — อ่านอย่างเดียว)</SectionTitle>

      {ddRows.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${ddRows.length},1fr)`, gap: 10, marginBottom: 14 }}>
          {ddRows.map((r) => (
            <div key={r.label} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: '6px 10px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{r.label}</div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{r.value}</div>
            </div>
          ))}
        </div>
      )}

      {(it.fabric_type || it.shirt_color || it.screen_color) && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          {[{ l: 'ประเภทผ้า', v: it.fabric_type }, { l: 'สีเสื้อ', v: it.shirt_color }, { l: 'สีสกรีน', v: it.screen_color }]
            .filter((f) => f.v).map((f) => (
              <div key={f.l} style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 6, padding: '5px 12px', fontSize: 12 }}>
                <span style={{ color: '#666' }}>{f.l}: </span><span style={{ fontWeight: 700 }}>{f.v}</span>
              </div>
            ))}
        </div>
      )}

      <div style={{ overflowX: 'auto', marginBottom: 14 }}>
        <table>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', minWidth: 160 }}>แบบ / รายการ</th>
              {sizes.map((s) => <th key={s} style={{ textAlign: 'center', minWidth: 48 }}>{s}</th>)}
              <th style={{ textAlign: 'center' }}>รวม</th>
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? rows.map((r, i) => (
              <tr key={i}>
                <td style={{ fontWeight: 600 }}>{r.style || '—'}</td>
                {sizes.map((s) => (
                  <td key={s} style={{ textAlign: 'center' }}>{parseInt(r.qtys?.[s]) > 0 ? r.qtys[s] : '—'}</td>
                ))}
                <td style={{ textAlign: 'center', fontWeight: 800, color: 'var(--primary)' }}>{legacyRowTotal(r.qtys)}</td>
              </tr>
            )) : (
              <tr><td colSpan={sizes.length + 2} style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>ไม่มีรายการ</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ textAlign: 'right', marginBottom: 16, fontSize: 13.5, fontWeight: 700 }}>
        จำนวนรวม: <span style={{ color: 'var(--primary)', fontSize: 17 }}>{grand}</span> ตัว
      </div>

      {it.production_note && (
        <div style={{ padding: '8px 14px', background: '#FFF7ED', borderRadius: 6, borderLeft: '3px solid #F97316', fontSize: 12.5, marginBottom: 16 }}>
          <span style={{ fontWeight: 700, color: '#C2410C' }}>หมายเหตุผลิต: </span>{it.production_note}
        </div>
      )}

      <LegacyImageGallery title="รูปแบบ / Mockup" urls={mockupImages} />
      <LegacyImageGallery title="ไฟล์งานออกแบบ (Artwork)" urls={artworkImages} />
      <LegacyImageGallery title="รูปอ้างอิงจากลูกค้า" urls={referenceImages} />
      {finishPhotos.length > 0 && (
        <div style={{ marginBottom: 4 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>รูปงานเสร็จ (QC)</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {finishPhotos.map((p, i) => (
              <a key={i} href={p.url} target="_blank" rel="noreferrer" style={{ textAlign: 'center' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.label} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)', display: 'block' }} />
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>{p.label}</div>
              </a>
            ))}
          </div>
        </div>
      )}

      {it.drive_folders?.jobFolderId && (
        <a href={`https://drive.google.com/drive/folders/${it.drive_folders.jobFolderId}`} target="_blank" rel="noreferrer"
          className="btn btn-outline btn-sm" style={{ marginTop: 16, display: 'inline-block' }}>
          📁 เปิดโฟลเดอร์ Drive เดิมของงานนี้
        </a>
      )}
    </div>
  )
}

function FilesTab({ job, onFileAdded }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('')
  const folderId = job.customers?.drive_folder_id

  async function handleFileChange(e, fileType) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')

    // แก้ AS-IS ปัญหาข้อ 12 ตาม Spec Test #33 — ต้องแจ้ง error ชัดเจน ไม่ error เงียบ ๆ
    if (!folderId) {
      setError('ลูกค้ารายนี้ยังไม่มี Drive Folder — กรุณาสร้าง Folder ให้ลูกค้าก่อน (จากหน้าลูกค้า) แล้วลองใหม่')
      return
    }

    setUploading(true)
    try {
      const uploadResult = await uploadFileClient(file, folderId, file.name)
      const { data, error: saveError } = await uploadJobFile({
        job_order_id: job.id,
        customer_id: job.customers?.id || null,
        file_type: fileType,
        file_name: file.name,
        drive_file_id: uploadResult.fileId || uploadResult.id || null,
        drive_folder_id: folderId,
        url: uploadResult.url || uploadResult.webViewLink || '',
      })
      if (saveError) setError(saveError)
      else onFileAdded(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปโหลดไม่สำเร็จ')
    } finally {
      setUploading(false)
    }
  }

  const fileTypes = Object.keys(FILE_TYPE_LABEL)

  return (
    <div className="card" style={{ padding: 18 }}>
      <SectionTitle>ไฟล์แนบทั้งหมด</SectionTitle>

      {!folderId && (
        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '10px 14px', fontSize: 12.5, color: '#92400E', marginBottom: 14 }}>
          ⚠️ ลูกค้ารายนี้ยังไม่มี Drive Folder — อัปโหลดไฟล์ใหม่ไม่ได้จนกว่าจะสร้าง Folder ให้ลูกค้าก่อน
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {fileTypes.map((ft) => (
          <label key={ft} className="btn btn-outline btn-sm" style={{ cursor: folderId ? 'pointer' : 'not-allowed', opacity: folderId ? 1 : .5 }}>
            + {FILE_TYPE_LABEL[ft]}
            <input type="file" hidden disabled={!folderId || uploading} onChange={(e) => handleFileChange(e, ft)} />
          </label>
        ))}
      </div>

      {uploading && <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>กำลังอัปโหลด...</p>}
      {error && (
        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--danger)', marginBottom: 12 }}>
          ⚠️ {error}
        </div>
      )}

      {(job.job_files || []).length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>ยังไม่มีไฟล์แนบ</p>
      ) : (
        <table>
          <thead><tr><th>ประเภท</th><th>ชื่อไฟล์</th><th>อัปโหลดเมื่อ</th><th></th></tr></thead>
          <tbody>
            {(job.job_files || []).map((f) => (
              <tr key={f.id}>
                <td><span className="badge badge-gray">{FILE_TYPE_LABEL[f.file_type] || f.file_type}</span></td>
                <td>{f.file_name}</td>
                <td>{fmtDate(f.uploaded_at)}</td>
                <td><a href={f.url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">เปิดดู</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function ActivityTab({ job }) {
  const history = [...(job.job_status_history || [])].sort(
    (a, b) => new Date(b.changed_at) - new Date(a.changed_at)
  )
  return (
    <div className="card" style={{ padding: 18 }}>
      <SectionTitle>ประวัติการเปลี่ยนแปลง</SectionTitle>
      {history.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>ยังไม่มีประวัติ</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {history.map((h) => (
            <div key={h.id} style={{ borderLeft: '2px solid var(--border)', paddingLeft: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                {h.field_changed}: {h.previous_value || '(ว่าง)'} → {h.new_value || '(ว่าง)'}
              </div>
              {h.note && <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{h.note}</div>}
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {h.changed_by_profile?.full_name || 'ระบบ'} · {fmtDate(h.changed_at)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function SectionTitle({ children }) {
  return (
    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 14, paddingBottom: 8, borderBottom: '2px solid var(--border)' }}>
      {children}
    </div>
  )
}

function InfoRow({ label, value, bold }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: 13 }}>
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ fontWeight: bold ? 700 : 500 }}>{value ?? '-'}</span>
    </div>
  )
}
