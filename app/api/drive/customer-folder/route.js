import { NextResponse }          from 'next/server'
import { createCustomerFolder } from '@/lib/drive'
import { authorizeDrive } from '@/lib/drive-auth'

/**
 * POST /api/drive/customer-folder
 * Body: { code, name }
 * Returns: { folderId }
 */
export async function POST(req) {
  try {
    const auth = await authorizeDrive()
    if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status })
    const { code, name } = await req.json()
    if (!code || !name) {
      return NextResponse.json({ error: 'code and name required' }, { status: 400 })
    }
    const { data: customer } = await auth.db.from('customers').select('id,drive_folder_id').eq('code', code).eq('name', name).maybeSingle()
    if (!customer) return NextResponse.json({ error: 'กรุณาบันทึกลูกค้าก่อนสร้างโฟลเดอร์' }, { status: 400 })
    if (customer.drive_folder_id) return NextResponse.json({ folderId: customer.drive_folder_id })
    const folderId = await createCustomerFolder(code, name)
    return NextResponse.json({ folderId })
  } catch (err) {
    console.error('[drive/customer-folder]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
