'use client'
import { useState } from 'react'
import { createJobFromInvoice } from '@/lib/actions/job-order.actions'

export default function InvoiceJobDialog({ invoice, onClose, onCreated }) {
  const [dueDate, setDueDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault(); if(busy) return
    setBusy(true); setError('')
    try {
      const result = await createJobFromInvoice(invoice.id, dueDate || null)
      if (result.error) setError(result.error)
      else onCreated(result.data)
    } catch { setError('เชื่อมต่อไม่สำเร็จ ลองใหม่ได้ ระบบจะตรวจใบงานเดิมก่อนสร้าง') }
    finally { setBusy(false) }
  }
  return <div className="no-print" style={{position:'fixed',inset:0,zIndex:1000,background:'#0008',display:'grid',placeItems:'center',padding:20}}>
    <form role="dialog" aria-modal="true" aria-labelledby="invoice-job-heading" className="card workflow-form" onSubmit={submit} style={{padding:24,width:'100%',maxWidth:480}}>
      <h2 id="invoice-job-heading">สร้างใบงานจาก {invoice.code}</h2>
      <p>นำลูกค้า รายการ จำนวน ไซส์ และรายละเอียดที่มีอยู่มาให้ ไม่ต้องกรอกใหม่</p>
      <label>วันส่งงานให้ลูกค้า<input autoFocus type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} disabled={busy}/></label>
      <p style={{color:'var(--text-muted)',fontSize:13}}>วันส่งงานแยกจากวันครบกำหนดชำระเงิน เว้นว่างได้หากยังไม่ตกลง แต่ต้องระบุก่อนเริ่มผลิต</p>
      {error && <p role="alert" style={{color:'var(--danger)'}}>{error}</p>}
      <div style={{display:'flex',gap:10,marginTop:18}}><button className="btn btn-primary" disabled={busy}>{busy?'กำลังเปิดใบงาน...':'สร้าง / เปิดใบงานเดิม'}</button><button className="btn btn-outline" type="button" disabled={busy} onClick={onClose}>ยกเลิก</button></div>
    </form>
  </div>
}
