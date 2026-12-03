'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'

export default function ResetPasswordPage() {
  const [ready,setReady]=useState(false)
  const [checking,setChecking]=useState(true)
  const [password,setPassword]=useState('')
  const [confirm,setConfirm]=useState('')
  const [busy,setBusy]=useState(false)
  const [done,setDone]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    let alive=true
    // The browser client completes the PKCE exchange during initialization;
    // getUser waits for it and verifies the session with the Auth server.
    const hash=new URLSearchParams(window.location.hash.slice(1))
    const query=new URLSearchParams(window.location.search)
    if(hash.has('error') || query.has('error')) {
      Promise.resolve().then(()=>{if(alive){setError('ลิงก์ไม่ถูกต้องหรือหมดอายุ กรุณาขออีเมลใหม่');setChecking(false)}})
      return ()=>{alive=false}
    }
    createClient().auth.getUser().then(({data,error:authError})=>{
      if(!alive)return
      if(authError || !data.user)setError('ลิงก์ไม่ถูกต้องหรือหมดอายุ กรุณาขอใหม่และเปิดในเบราว์เซอร์เดิม')
      else setReady(true)
    }).catch(()=>{if(alive)setError('ตรวจสอบลิงก์ไม่สำเร็จ กรุณาลองเปิดใหม่')}).finally(()=>{if(alive)setChecking(false)})
    return ()=>{alive=false}
  },[])
  async function submit(event) {
    event.preventDefault();setError('')
    if(password.length<8)return setError('ใช้รหัสผ่านอย่างน้อย 8 ตัวอักษร')
    if(password!==confirm)return setError('รหัสผ่านทั้งสองช่องไม่ตรงกัน')
    setBusy(true)
    try {
      const {error:updateError}=await createClient().auth.updateUser({password})
      if(updateError)setError('บันทึกไม่สำเร็จ: '+updateError.message)
      else {setPassword('');setConfirm('');setDone(true)}
    } catch {setError('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่')}
    finally {setBusy(false)}
  }
  return <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:20,background:'#1a1a1a'}}>
    <section className="card workflow-form" style={{width:'100%',maxWidth:440,padding:28}}>
      <h1 style={{fontSize:23,fontWeight:800}}>ตั้งรหัสผ่านใหม่</h1>
      {checking && <p role="status">กำลังตรวจสอบลิงก์…</p>}
      {error && <p role="alert" style={{color:'#b91c1c',margin:'14px 0'}}>{error}</p>}
      {done ? <div role="status"><p style={{margin:'16px 0'}}>บันทึกรหัสผ่านแล้ว ใช้รหัสนี้ในการเข้าใช้งานครั้งต่อไปได้</p><Link className="btn btn-primary" href="/dashboard">เข้าใช้งาน CSCREEN</Link></div> : ready && <form onSubmit={submit} style={{marginTop:20}}>
        <label>รหัสผ่านใหม่<input type="password" autoComplete="new-password" minLength={8} required value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} /></label>
        <label>ยืนยันรหัสผ่านใหม่<input type="password" autoComplete="new-password" minLength={8} required value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)} /></label>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy?'กำลังบันทึก…':'บันทึกรหัสผ่าน'}</button>
      </form>}
      {!done && <p style={{marginTop:24}}><Link href="/forgot-password">ขอลิงก์ตั้งรหัสผ่านใหม่</Link></p>}
    </section>
  </main>
}
