'use client'
// app/(dashboard)/settings/brands/page.jsx [NEW] — CRUD Brand พื้นฐาน ตาม Spec Folder Structure
// section 4 ("UI Template เต็มรูปแบบเป็น Phase 2" — ตอนนี้แค่ code/name/legal_name/ที่อยู่/
// เลขผู้เสียภาษี/เบอร์/อีเมล/is_active เท่านั้น)
import { useState, useEffect } from 'react'
import { listBrands, createBrand, updateBrand } from '@/lib/actions/brand.actions'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const emptyForm = () => ({
  code: '', name: '', legal_name: '', address: '', tax_id: '', phone: '', email: '', is_active: true,
})

export default function BrandsSettingsPage() {
  const [brands, setBrands] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    const { data, error } = await listBrands()
    if (error) setError(error)
    setBrands(data || [])
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  function startEdit(b) {
    setEditId(b.id)
    setForm({
      code: b.code, name: b.name, legal_name: b.legal_name || '', address: b.address || '',
      tax_id: b.tax_id || '', phone: b.phone || '', email: b.email || '', is_active: b.is_active,
    })
    setShowForm(true)
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    const result = editId ? await updateBrand(editId, form) : await createBrand(form)
    setSaving(false)
    if (result.error) { setError(result.error); return }
    setShowForm(false)
    setEditId(null)
    setForm(emptyForm())
    load()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>ตั้งค่า Brand</h1>
          <p>จัดการ Brand ที่ใช้ในเอกสาร (ใบเสนอราคา/ใบงาน) — เวอร์ชันเต็มรูปแบบอยู่ใน Phase 2</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); setEditId(null); setForm(emptyForm()) }}>
          {showForm ? '✕ ปิด' : '+ เพิ่ม Brand'}
        </button>
      </div>

      {showForm && (
        <div className="card" style={{ padding: 18, marginBottom: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 10, marginBottom: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label>รหัส Brand *</label>
              <input value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} disabled={!!editId} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label>ชื่อ Brand *</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label>ชื่อนิติบุคคล</label>
              <input value={form.legal_name} onChange={e => setForm({ ...form, legal_name: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label>เลขประจำตัวผู้เสียภาษี</label>
              <input value={form.tax_id} onChange={e => setForm({ ...form, tax_id: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, gridColumn: '1 / -1' }}>
              <label>ที่อยู่</label>
              <input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label>เบอร์โทร</label>
              <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <label>อีเมล</label>
              <input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer', marginBottom: 12 }}>
            <input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} style={{ width: 'auto' }} />
            เปิดใช้งาน
          </label>
          {error && (
            <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--danger)', marginBottom: 12 }}>
              ⚠️ {error}
            </div>
          )}
          <button className="btn btn-primary" disabled={saving} onClick={handleSave}>
            {saving ? 'กำลังบันทึก...' : 'บันทึก'}
          </button>
        </div>
      )}

      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? <LoadingSpinner /> : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead><tr><th>รหัส</th><th>ชื่อ Brand</th><th>เลขผู้เสียภาษี</th><th>สถานะ</th><th>ค่าเริ่มต้น</th><th></th></tr></thead>
              <tbody>
                {brands.map(b => (
                  <tr key={b.id}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{b.code}</td>
                    <td>{b.name}</td>
                    <td>{b.tax_id || '-'}</td>
                    <td><span className={b.is_active ? 'badge badge-green' : 'badge badge-gray'}>{b.is_active ? 'เปิดใช้งาน' : 'ปิด'}</span></td>
                    <td>{b.is_default ? '⭐ ค่าเริ่มต้น' : ''}</td>
                    <td><button className="btn btn-outline btn-sm" onClick={() => startEdit(b)}>✏️ แก้ไข</button></td>
                  </tr>
                ))}
                {brands.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>ยังไม่มี Brand</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
