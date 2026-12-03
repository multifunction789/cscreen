'use client'
import { useState } from 'react'
import { updateJobOrderItems } from '@/lib/actions/job-order.actions'
import { DEFAULT_SIZES } from '@/lib/jobOrderV2Ui'
import { validateJobItems } from '@/lib/workflow.mjs'

const blank = () => ({ style_name: '', quantity: 1, unit: 'ชิ้น', fabric_type: '', shirt_color: '', screen_color: '', technique: '', print_position: '', color_count: '', unit_price: '', note: '', variants: [], source_data: null })
const toForm = item => ({ ...blank(), ...item, variants: (item.job_order_variants || []).map(v => ({ size_label: v.size_label, qty: v.qty })) })

export default function JobItemsEditor({ job, locked, onSaved }) {
  const [items, setItems] = useState(() => job.job_order_items?.length ? job.job_order_items.map(toForm) : [blank()])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const disabled = locked || saving
  function patch(index, data) { setItems(rows => rows.map((row, i) => i === index ? { ...row, ...data } : row)) }
  async function save() {
    const payload = items.map((it, seq) => ({ ...it, seq, quantity: Number(it.quantity), color_count: it.color_count === '' || it.color_count == null ? null : Number(it.color_count), unit_price: it.unit_price === '' || it.unit_price == null ? null : Number(it.unit_price), variants: it.variants.map(v => ({ ...v, qty: Number(v.qty) })) }))
    const problem = validateJobItems(payload)
    if (problem) return setError(problem)
    setSaving(true); setError('')
    try {
      const result = await updateJobOrderItems(job.id, payload, job.revision)
      if (result.error) setError(result.error)
      else { setItems(result.data.job_order_items.map(toForm)); onSaved(result.data) }
    } catch { setError('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่ ข้อมูลที่กรอกยังอยู่') }
    finally { setSaving(false) }
  }
  return <section className="card workflow-form" style={{ padding: 18 }}>
    <h2>รายการและสเปกการผลิต</h2>
    <p style={{ color: 'var(--text-muted)' }}>ข้อมูลจากเอกสารต้นทางถูกนำมาให้แล้ว ระบุไซส์เฉพาะรายการที่ต้องแยกไซส์</p>
    {items.map((it, i) => <fieldset disabled={disabled} key={i} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, margin: '16px 0' }}>
      <legend>รายการที่ {i + 1}</legend>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
        <label>ชื่อสินค้า / บริการ<input value={it.style_name || ''} onChange={e => patch(i, { style_name: e.target.value })} /></label>
        <label>จำนวนรวม<input type="number" min="0" step="any" disabled={!!it.variants.length} value={it.variants.length ? it.variants.reduce((n, v) => n + Number(v.qty || 0), 0) : it.quantity} onChange={e => patch(i, { quantity: e.target.value })} /></label>
        <label>หน่วย<input value={it.unit} onChange={e => patch(i, { unit: e.target.value })} /></label>
        {[['neck_type','แบบคอ'],['sleeve_type','แขน'],['fit_type','ทรง'],['print_size','ขนาดลาย']].map(([field,label]) => <label key={field}>{label}<input value={it.production_details?.[field] || ''} onChange={e => patch(i, { production_details: { ...it.production_details, [field]: e.target.value } })} /></label>)}
        {[['fabric_type','ชนิดผ้า'],['shirt_color','สีสินค้า'],['technique','เทคนิค'],['print_position','ตำแหน่งพิมพ์'],['screen_color','สีลาย']].map(([field,label]) => <label key={field}>{label}<input value={it[field] || ''} onChange={e => patch(i, { [field]: e.target.value })} /></label>)}
        <label>จำนวนสี<input type="number" min="0" value={it.color_count ?? ''} onChange={e => patch(i, { color_count: e.target.value })} /></label>
        <label>ราคา/หน่วย<input type="number" min="0" step="0.01" value={it.unit_price ?? ''} onChange={e => patch(i, { unit_price: e.target.value })} /></label>
      </div>
      <label>หมายเหตุผลิต<textarea value={it.note || ''} onChange={e => patch(i, { note: e.target.value })} /></label>
      {!!it.variants.length && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
        {it.variants.map((v, k) => <div key={k} style={{ width: 110 }}>
          <label>ไซส์<input aria-label={`รายการ ${i + 1} ไซส์ ${k + 1}`} value={v.size_label} onChange={e => patch(i, { variants: it.variants.map((x, n) => n === k ? { ...x, size_label: e.target.value } : x) })} /></label>
          <label>จำนวน<input type="number" min="0" step="1" value={v.qty} onChange={e => patch(i, { variants: it.variants.map((x, n) => n === k ? { ...x, qty: e.target.value } : x) })} /></label>
          <button className="btn btn-outline btn-sm" onClick={() => patch(i, { variants: it.variants.filter((_, n) => n !== k) })}>ลบไซส์</button>
        </div>)}
      </div>}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn btn-outline btn-sm" onClick={() => patch(i, { variants: [...it.variants, { size_label: '', qty: 0 }] })}>+ เพิ่มไซส์</button>
        {!it.variants.length && <button className="btn btn-outline btn-sm" onClick={() => patch(i, { variants: DEFAULT_SIZES.map(size_label => ({ size_label, qty: 0 })) })}>ใช้ตารางไซส์เสื้อ</button>}
        {items.length > 1 && <button className="btn btn-outline btn-sm" onClick={() => setItems(rows => rows.filter((_, n) => n !== i))}>ลบรายการ</button>}
      </div>
    </fieldset>)}
    {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
    {!locked && <div style={{ display: 'flex', gap: 10 }}><button disabled={saving} className="btn btn-outline" onClick={() => setItems(rows => [...rows, blank()])}>+ เพิ่มรายการ</button><button disabled={saving} className="btn btn-primary" onClick={save}>{saving ? 'กำลังบันทึก...' : 'บันทึกรายการ'}</button></div>}
  </section>
}
