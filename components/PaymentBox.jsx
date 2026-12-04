import { SHOP } from '@/lib/shop'

/**
 * ช่องทางชำระเงินแบบกะทัดรัด — วางใต้กล่องยอดรวม (คอลัมน์ขวา ~272px) ในใบแจ้งหนี้/ใบเสร็จ
 * เดิมเป็นแถบเต็มความกว้างใต้ยอดรวม พอมีรูป Mockup แล้วเอกสารล้นเป็น 2 หน้า
 */
export default function PaymentBox({ code, color, border, bg }) {
  return (
    <div style={{
      marginTop: 8, border: `1px solid ${border}`, borderRadius: 10,
      padding: '7px 10px', background: `linear-gradient(135deg,#fff,${bg})`,
    }}>
      <div style={{ fontSize: 10.5, color, fontWeight: 900 }}>ช่องทางชำระเงิน / PAYMENT</div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 3 }}>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.45 }}>
          <div style={{ fontSize: 13.5, fontWeight: 900, letterSpacing: .4, color: '#111' }}>{SHOP.bankAccount}</div>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#111' }}>ธนาคารกสิกรไทย</div>
          <div style={{ fontSize: 10, color: '#374151' }}>ชื่อบัญชี: {SHOP.bankName}</div>
        </div>
        <div style={{ width: 72, height: 72, borderRadius: 8, border: `1px solid ${border}`, background: '#fff', overflow: 'hidden', flexShrink: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/qr-payment.jpg" alt="QR" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>
      </div>
      <div style={{ fontSize: 9, color: '#555', marginTop: 4, lineHeight: 1.45 }}>
        โอนแล้วส่งสลิปพร้อมแจ้งเลขที่ <strong>{code}</strong> ทาง LINE: <strong>{SHOP.line}</strong>
      </div>
    </div>
  )
}
