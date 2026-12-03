'use client'
// app/(dashboard)/joborder/new/page.jsx [NEW] — ฟอร์ม Quick Job ตาม Spec section 5:
// input = customer_id (หรือสร้างลูกค้าใหม่ inline), item_desc คร่าว ๆ, due_date, is_urgent
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getCustomers, insertCustomer } from '@/lib/db'
import { createQuickJob } from '@/lib/actions/job-order.actions'
import { listBrands } from '@/lib/actions/brand.actions'
import { todayStr } from '@/lib/docUtils'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function NewQuickJobPage() {
  const router = useRouter()
  const [customers, setCustomers] = useState([])
  const [brands, setBrands] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [customerId, setCustomerId] = useState('')
  const [newCustomerMode, setNewCustomerMode] = useState(false)
  const [newCustomerName, setNewCustomerName] = useState('')
  const [newCustomerPhone, setNewCustomerPhone] = useState('')
  const [itemDesc, setItemDesc] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [isUrgent, setIsUrgent] = useState(false)
  const [brandId, setBrandId] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    (async () => {
      const [custRes, brandRes] = await Promise.all([getCustomers(), listBrands()])
      setCustomers(custRes.data || [])
      const defaultBrand = (brandRes.data || []).find((b) => b.is_default)
      setBrands(brandRes.data || [])
      if (defaultBrand) setBrandId(defaultBrand.id)
      setLoading(false)
    })()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSaving(true)

    let finalCustomerId = customerId
    if (newCustomerMode) {
      if (!newCustomerName.trim()) {
        setError('กรุณากรอกชื่อลูกค้าใหม่')
        setSaving(false)
        return
      }
      const { data: newCust, error: custError } = await insertCustomer({
        code: 'CUS-' + crypto.randomUUID(),
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim() || null,
      })
      if (custError) {
        setError('สร้างลูกค้าใหม่ไม่สำเร็จ: ' + custError.message)
        setSaving(false)
        return
      }
      finalCustomerId = newCust.id
    }

    if (!finalCustomerId) {
      setError('กรุณาเลือกลูกค้า หรือสร้างลูกค้าใหม่')
      setSaving(false)
      return
    }
    if (!itemDesc.trim()) {
      setError('กรุณากรอกรายละเอียดงาน')
      setSaving(false)
      return
    }

    const { data, error } = await createQuickJob({
      customer_id: finalCustomerId,
      item_desc: itemDesc.trim(),
      due_date: dueDate || null,
      is_urgent: isUrgent,
      note: note.trim() || null,
      brand_id: brandId || null,
    })

    if (error) {
      setError(error)
      setSaving(false)
      return
    }

    router.push(`/joborder/${data.id}`)
  }

  if (loading) return <LoadingSpinner text="กำลังโหลดข้อมูล..." />

  return (
    <div style={{ maxWidth: 640 }}>
      <div className="page-header">
        <div>
          <h1>เปิดงานก่อนออกบิล</h1>
          <p>สำหรับงานที่ยังไม่มีใบแจ้งหนี้ หากออกใบแจ้งหนี้แล้ว ให้ใช้ปุ่มสร้างใบงานจากหน้าใบแจ้งหนี้</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>ลูกค้า</label>
          {!newCustomerMode ? (
            <>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">-- เลือกลูกค้า --</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button type="button" onClick={() => setNewCustomerMode(true)}
                style={{ alignSelf: 'flex-start', fontSize: 12, color: 'var(--primary)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                + สร้างลูกค้าใหม่
              </button>
            </>
          ) : (
            <>
              <input placeholder="ชื่อลูกค้าใหม่" value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} />
              <input placeholder="เบอร์โทร (ไม่บังคับ)" value={newCustomerPhone} onChange={(e) => setNewCustomerPhone(e.target.value)} />
              <button type="button" onClick={() => setNewCustomerMode(false)}
                style={{ alignSelf: 'flex-start', fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                ← เลือกลูกค้าเดิมแทน
              </button>
            </>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>รายละเอียดงาน</label>
          <textarea value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} placeholder="เช่น เสื้อโปโล 30 ตัว สกรีนโลโก้หน้าอก" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>กำหนดส่ง</label>
            <input type="date" min={todayStr()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Brand</label>
            <select value={brandId} onChange={(e) => setBrandId(e.target.value)}>
              <option value="">-- ไม่ระบุ --</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
          <input type="checkbox" checked={isUrgent} onChange={(e) => setIsUrgent(e.target.checked)} style={{ width: 'auto' }} />
          🔥 งานด่วน
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>หมายเหตุ</label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="(ไม่บังคับ)" />
        </div>

        {error && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--danger)' }}>
            ⚠️ {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => router.back()}>ยกเลิก</button>
          <button type="submit" disabled={saving} className="btn btn-primary" style={{ opacity: saving ? .7 : 1 }}>
            {saving ? 'กำลังบันทึก...' : 'สร้าง Job Order'}
          </button>
        </div>
      </form>
    </div>
  )
}
