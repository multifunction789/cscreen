'use client'
import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'

export default function ForgotPasswordPage() {
  const [email,setEmail]=useState('')
  const [busy,setBusy]=useState(false)
  const [sent,setSent]=useState(false)
  const [error,setError]=useState('')
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const {error:sendError}=await createClient().auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+'/reset-password'})
      if(sendError) {
        setError(sendError.status===429 ? 'ขออีเมลบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' : 'ส่งอีเมลไม่สำเร็จ: '+sendError.message)
      } else setSent(true)
    } catch { setError('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่') }
    finally { setBusy(false) }
  }
  return <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:20,background:'#1a1a1a'}}>
    <section className="card workflow-form" style={{width:'100%',maxWidth:440,padding:28}}>
      <h1 style={{fontSize:23,fontWeight:800}}>ตั้งรหัสผ่าน / ลืมรหัสผ่าน</h1>
      <p style={{margin:'12px 0 20px'}}>กรอกอีเมลที่มีบัญชี CSCREEN เพื่อขอลิงก์ตั้งรหัสผ่านครั้งแรกหรือตั้งรหัสใหม่</p>
      {sent ? <div role="status"><p>หากอีเมลนี้มีบัญชีในระบบ คุณจะได้รับลิงก์ตั้งรหัสผ่าน กรุณาตรวจกล่องจดหมายและจดหมายขยะ</p><p style={{margin:'12px 0'}}>เปิดลิงก์ล่าสุดในเบราว์เซอร์และอุปกรณ์เดียวกับที่ขออีเมลนี้</p><button className="btn btn-outline" onClick={()=>setSent(false)}>ขออีเมลอีกครั้ง</button></div> :
      <form onSubmit={submit}>
        <label>อีเมล<input type="email" autoComplete="email" required value={email} disabled={busy} onChange={e=>setEmail(e.target.value)} /></label>
        {error && <p role="alert" style={{color:'#b91c1c',margin:'12px 0'}}>{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy?'กำลังส่ง…':'ส่งลิงก์ตั้งรหัสผ่าน'}</button>
      </form>}
      <p style={{marginTop:24}}><Link href="/login">← กลับเข้าสู่ระบบ</Link></p>
    </section>
  </main>
}
