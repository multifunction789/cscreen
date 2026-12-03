'use client'
// app/(dashboard)/settings/users/page.jsx [NEW] — จัดการ role พื้นฐาน ตาม Spec Folder Structure
// section 4 ("จัดการ role พื้นฐาน") — นี่คือหน้าที่ Owner/Admin กด Activate ผู้ใช้ใหม่ตาม Rev.2
// User Provisioning (profiles.is_active default false — ต้องมากด Activate เองเสมอ)
import { useState, useEffect } from 'react'
import { listProfiles, updateProfileRole } from '@/lib/actions/profile.actions'
import { fmtDate } from '@/lib/shop'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const ROLES = ['owner', 'admin', 'sales', 'designer', 'production', 'accounting']
const ROLE_LABEL = {
  owner: 'Owner', admin: 'Admin', sales: 'ฝ่ายขาย', designer: 'ฝ่ายออกแบบ',
  production: 'ฝ่ายผลิต', accounting: 'ฝ่ายบัญชี',
}

export default function UsersSettingsPage() {
  const [profiles, setProfiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingId, setSavingId] = useState(null)

  async function load() {
    setLoading(true)
    const { data, error } = await listProfiles()
    if (error) setError(error)
    setProfiles(data || [])
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function handleToggleActive(p) {
    setSavingId(p.id)
    const { error } = await updateProfileRole(p.id, { is_active: !p.is_active })
    setSavingId(null)
    if (error) { alert('เกิดข้อผิดพลาด: ' + error); return }
    load()
  }

  async function handleRoleChange(p, role) {
    setSavingId(p.id)
    const { error } = await updateProfileRole(p.id, { role })
    setSavingId(null)
    if (error) { alert('เกิดข้อผิดพลาด: ' + error); return }
    load()
  }

  if (loading) return <LoadingSpinner text="กำลังโหลดรายชื่อผู้ใช้..." />

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>ผู้ใช้งาน &amp; สิทธิ์</h1>
          <p>สมัครบัญชีใหม่แล้วยัง &ldquo;ใช้งานไม่ได้&rdquo; จนกว่า Owner/Admin จะกด Activate ที่นี่</p>
        </div>
      </div>

      {error && (
        <div className="card" style={{ padding: 16, marginBottom: 16, borderColor: 'var(--danger)', color: 'var(--danger)' }}>
          ⚠️ {error}
          {error.includes('owner/admin') || error.toLowerCase().includes('forbidden') ? (
            <p style={{ marginTop: 6, fontSize: 12.5 }}>หน้านี้ใช้ได้เฉพาะ Owner/Admin เท่านั้น</p>
          ) : null}
        </div>
      )}

      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>ชื่อ</th><th>Role</th><th>สถานะ</th><th>สมัครเมื่อ</th><th></th></tr></thead>
            <tbody>
              {profiles.map(p => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 600 }}>{p.full_name || '(ยังไม่ตั้งชื่อ)'}</td>
                  <td>
                    <select value={p.role} disabled={savingId === p.id}
                      onChange={(e) => handleRoleChange(p, e.target.value)} style={{ minWidth: 140 }}>
                      {ROLES.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  </td>
                  <td><span className={p.is_active ? 'badge badge-green' : 'badge badge-yellow'}>{p.is_active ? 'ใช้งานได้' : 'รอ Activate'}</span></td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{fmtDate(p.created_at)}</td>
                  <td>
                    <button
                      className={p.is_active ? 'btn btn-outline btn-sm' : 'btn btn-success btn-sm'}
                      disabled={savingId === p.id}
                      onClick={() => handleToggleActive(p)}
                      style={{ opacity: savingId === p.id ? .6 : 1 }}
                    >
                      {p.is_active ? 'ปิดการใช้งาน' : '✅ Activate'}
                    </button>
                  </td>
                </tr>
              ))}
              {profiles.length === 0 && (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>ไม่มีข้อมูล</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
