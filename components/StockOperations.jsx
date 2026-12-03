'use client'
import { useEffect, useState } from 'react'
import { createMaterial, moveMaterial, listStockMovements } from '@/lib/actions/stock.actions'
import { getJobOrdersLight } from '@/lib/db'
import { fmtDate } from '@/lib/shop'

export default function StockOperations({ materials, onChanged }) {
  const [mode, setMode] = useState('')
  const [jobs, setJobs] = useState([])
  const [history, setHistory] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', unit: 'ชิ้น', category: '', min: 0, materialId: '', jobId: '', qty: '', note: '', kind: 'issue' })
  const [requestId, setRequestId] = useState(null)
  useEffect(() => { getJobOrdersLight().then(({data}) => setJobs(data || [])) }, [])
  async function showHistory() {
    setMode('history'); setError('')
    const result = await listStockMovements()
    if(result.error) setError(result.error)
    else setHistory(result.data || [])
  }
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('')
    const token = requestId || crypto.randomUUID()
    setRequestId(token)
    try {
      const result = mode === 'new' ? await createMaterial({ ...form, min: Number(form.min) }) : await moveMaterial({ ...form, qty: Number(form.qty), requestId: token })
      if (result.error) return setError(result.error)
      setRequestId(null); setMode(''); await onChanged()
    } catch { setError('การเชื่อมต่อขัดข้อง กดบันทึกซ้ำได้โดยไม่ลงเคลื่อนไหวซ้ำ') }
    finally { setBusy(false) }
  }
  const field=(key,value)=>setForm(f=>({...f,[key]:value}))
  return <section className="card workflow-form" style={{padding:16}}>
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="btn btn-primary" onClick={()=>{setMode('new');setError('')}}>+ เพิ่มวัตถุดิบ</button><button className="btn btn-outline" onClick={()=>{setMode('move');setError('')}}>เบิกใช้ / คืนจากงาน</button><button className="btn btn-outline" onClick={showHistory}>ประวัติเคลื่อนไหว</button></div>
    {['new','move'].includes(mode) && <form onSubmit={save} style={{marginTop:16}}><fieldset disabled={busy} style={{border:0,padding:0,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>
      {mode==='new' ? <><label>ชื่อวัตถุดิบ<input required value={form.name} onChange={e=>field('name',e.target.value)}/></label><label>หน่วย<input required value={form.unit} onChange={e=>field('unit',e.target.value)}/></label><label>หมวด<input value={form.category} onChange={e=>field('category',e.target.value)}/></label><label>ขั้นต่ำ<input type="number" min="0" step="any" value={form.min} onChange={e=>field('min',e.target.value)}/></label></> : <><label>วัตถุดิบ<select required value={form.materialId} onChange={e=>field('materialId',e.target.value)}><option value="">เลือกวัตถุดิบ</option>{materials.map(m=><option key={m.id} value={m.id}>{m.name} · เหลือ {m.qty} {m.unit}</option>)}</select></label><label>ใบงาน<select required value={form.jobId} onChange={e=>field('jobId',e.target.value)}><option value="">เลือกใบงาน</option>{jobs.map(j=><option key={j.id} value={j.id}>{j.code} · {j.customers?.name}</option>)}</select></label><label>ประเภท<select value={form.kind} onChange={e=>field('kind',e.target.value)}><option value="issue">เบิกใช้งาน</option><option value="return">คืนจากงาน</option></select></label><label>จำนวน<input required type="number" min="0.001" step="any" value={form.qty} onChange={e=>field('qty',e.target.value)}/></label><label>หมายเหตุ<input value={form.note} onChange={e=>field('note',e.target.value)}/></label></>}
      <button className="btn btn-primary" type="submit">{busy?'กำลังบันทึก...':'บันทึก'}</button><button className="btn btn-outline" type="button" onClick={()=>setMode('')}>ปิด</button>
    </fieldset></form>}
    {error && <p role="alert" style={{color:'var(--danger)'}}>{error}</p>}
    {mode==='history' && <div style={{overflowX:'auto',marginTop:16}}><p>100 รายการล่าสุด · ยอดยกมาเป็นค่าจากระบบเดิม ต้องตรวจนับยืนยันก่อนใช้อ้างอิง</p><table><thead><tr><th>วันที่</th><th>วัตถุดิบ</th><th>ประเภท</th><th>จำนวน</th><th>คงเหลือหลังทำรายการ</th><th>ใบงาน</th></tr></thead><tbody>{history.map(h=><tr key={h.id}><td>{fmtDate(h.created_at)}</td><td>{h.materials?.name}</td><td>{{opening:'ยอดยกมา',receive:'รับเข้า',issue:'เบิก',return:'คืน'}[h.kind]}</td><td>{h.qty_change}</td><td>{h.balance_after}</td><td>{h.job_orders?.code || '—'}</td></tr>)}</tbody></table></div>}
  </section>
}
