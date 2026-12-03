'use client'
import { useEffect, useState } from 'react'
import { getWorkflowContext, updateJobPlan, linkJobInvoice } from '@/lib/actions/job-order.actions'
import { getInvoices } from '@/lib/db'

export default function JobPlanEditor({ job, role, locked, onSaved }) {
  const [people, setPeople] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [invoices, setInvoices] = useState([])
  const [invoiceId, setInvoiceId] = useState('')
  const [form, setForm] = useState(() => ({ due_date: job.due_date || '', artwork_due_date: job.artwork_due_date || '', assigned_to: job.assigned_to || '', next_action: job.next_action || '', problem_note: job.problem_note || '', is_urgent: job.is_urgent }))
  const canPlan = ['owner','admin','sales'].includes(role)
  const canWrite = ['owner','admin','sales','designer','production'].includes(role)
  useEffect(() => { let active = true; getWorkflowContext().then(result => { if (active) { setPeople(result.data?.assignees || []); if(result.error) setError(result.error) } }); return () => { active = false } }, [])
  useEffect(() => {
    if (job.invoice_id || !canPlan) return
    let active = true
    getInvoices().then(({data}) => { if(active) setInvoices((data || []).filter(i=>i.customer_id===job.customer_id)) })
    return ()=>{active=false}
  }, [job.invoice_id,job.customer_id,canPlan])
  async function connectInvoice() {
    if (!invoiceId || !window.confirm('เชื่อมใบแจ้งหนี้กับใบงานนี้ โดยเก็บรายการผลิตเดิมไว้ ใช่ไหม?')) return
    setSaving(true);setError('')
    try { const result=await linkJobInvoice(job.id,invoiceId);if(result.error)setError(result.error);else onSaved(result.data) }
    catch {setError('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่')}
    finally {setSaving(false)}
  }
  async function save(e) {
    e.preventDefault(); setSaving(true); setError('')
    const patch = canPlan ? form : { next_action: form.next_action, problem_note: form.problem_note }
    try {
      const result = await updateJobPlan(job.id, patch, job.revision)
      if (result.error) setError(result.error)
      else onSaved(result.data)
    } catch { setError('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่') }
    finally { setSaving(false) }
  }
  return <form className="card workflow-form" style={{ padding: 18, marginBottom: 16 }} onSubmit={save}>
    <h2>แผนงานและสิ่งที่ต้องทำต่อ</h2>
    <fieldset disabled={locked || saving || !canWrite} style={{ border: 0, padding: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
        <label>วันส่งงานให้ลูกค้า<input disabled={!canPlan} type="date" value={form.due_date} onChange={e => setForm({ ...form, due_date: e.target.value })} /></label>
        <label>กำหนดส่งแบบ<input disabled={!canPlan} type="date" value={form.artwork_due_date} onChange={e => setForm({ ...form, artwork_due_date: e.target.value })} /></label>
        <label>ผู้รับผิดชอบ<select disabled={!canPlan} value={form.assigned_to} onChange={e => setForm({ ...form, assigned_to: e.target.value })}><option value="">ยังไม่มอบหมาย</option>{people.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
      </div>
      <label>สิ่งที่ต้องทำต่อ<textarea value={form.next_action} onChange={e => setForm({ ...form, next_action: e.target.value })} placeholder="เช่น ส่งแบบรอบแก้ให้ลูกค้ายืนยัน" /></label>
      <label>ปัญหา / สิ่งที่กำลังรอ<textarea value={form.problem_note} onChange={e => setForm({ ...form, problem_note: e.target.value })} placeholder="เช่น รอเสื้อไซส์ L จากซัพพลายเออร์" /></label>
      <label><input disabled={!canPlan} type="checkbox" checked={form.is_urgent} onChange={e => setForm({ ...form, is_urgent: e.target.checked })} /> งานเร่งด่วน</label>
      {!locked && canWrite && <button className="btn btn-primary" type="submit">{saving ? 'กำลังบันทึก...' : 'บันทึกแผนงาน'}</button>}
    </fieldset>
    {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
    {!job.invoice_id && canPlan && <div style={{marginTop:16}}><label>เชื่อมใบแจ้งหนี้ของลูกค้ารายนี้<select value={invoiceId} onChange={e=>setInvoiceId(e.target.value)} disabled={saving}><option value="">เลือกใบแจ้งหนี้ที่ออกไว้แล้ว</option>{invoices.map(i=><option key={i.id} value={i.id}>{i.code} · {i.total} บาท</option>)}</select></label><button type="button" disabled={!invoiceId || saving} className="btn btn-outline" onClick={connectInvoice}>เชื่อมกับใบงานเดิม</button><p style={{fontSize:12,color:'var(--text-muted)'}}>เชื่อมเอกสารโดยไม่สร้างใบงานซ้ำและไม่เขียนทับรายการผลิต</p></div>}
  </form>
}
