export function thaiAmountToWords(amount) {
  const value=Number(amount || 0)
  if(!Number.isFinite(value)) return ''
  const digits=['','หนึ่ง','สอง','สาม','สี่','ห้า','หก','เจ็ด','แปด','เก้า']
  const positions=['','สิบ','ร้อย','พัน','หมื่น','แสน']
  function chunk(n) {
    if(n>=1000000) return chunk(Math.floor(n/1000000))+'ล้าน'+chunk(n%1000000)
    const s=String(n)
    return [...s].map((char,i)=>{
      const d=Number(char),p=s.length-i-1
      if(!d)return ''
      if(p===1 && d===1)return 'สิบ'
      if(p===1 && d===2)return 'ยี่สิบ'
      if(p===0 && d===1 && n>10)return 'เอ็ด'
      return digits[d]+positions[p]
    }).join('')
  }
  const cents=Math.round((Math.abs(value)+Number.EPSILON)*100)
  const baht=Math.floor(cents/100),satang=cents%100
  return (value<0?'ลบ':'')+(baht?chunk(baht):'ศูนย์')+'บาท'+(satang?chunk(satang)+'สตางค์':'ถ้วน')
}
