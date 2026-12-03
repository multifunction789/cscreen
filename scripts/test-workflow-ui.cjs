// Render real client components with inert action imports. No credentials,
// database requests, or production data. Also provides a local visual fixture.
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const ts = require('typescript')
const React = require('react')
const {renderToStaticMarkup} = require('react-dom/server')
const cache = new Map()
function load(file) {
  const full=path.resolve(file)
  if(cache.has(full))return cache.get(full)
  const module={exports:{}};cache.set(full,module.exports)
  const source=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText
  const importer=name=>{
    if(name.startsWith('@/lib/actions/') || name==='@/lib/db' || name==='@/lib/driveClient')return new Proxy({}, {get:()=>async()=>({data:[],error:null})})
    if(name.startsWith('@/') || name.startsWith('.')){
      let target=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(full),name)
      if(!fs.existsSync(target))target=['.jsx','.js','.mjs','.ts'].map(ext=>target+ext).find(fs.existsSync)
      return load(target)
    }
    return require(name)
  }
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`,{filename:full})(importer,module,module.exports)
  cache.set(full,module.exports);return module.exports
}
const JobItems=load('components/joborder-v2/JobItemsEditor.jsx').default
const JobDetail=load('components/joborder-v2/JobOrderDetail.jsx').default
const JobDialog=load('components/InvoiceJobDialog.jsx').default
const Stock=load('components/StockOperations.jsx').default
const fixture={id:'fixture-job',code:'JOB-TEST-01',revision:0,customer_id:'fixture-customer',customers:{id:'fixture-customer',name:'ลูกค้าตัวอย่าง',phone:'—'},item_desc:'เสื้อและกระเป๋า',due_date:'2026-10-12',assigned_to:null,is_urgent:true,job_status:'Active',artwork_status:'Designing',production_status:'Waiting',payment_status:'Unpaid',next_action:'ส่งแบบให้ลูกค้าตรวจ',problem_note:'รอยืนยันสีสินค้า',job_order_items:[{style_name:'กระเป๋าผ้า',quantity:12,unit:'ใบ',unit_price:100,job_order_variants:[]},{style_name:'เสื้อไซส์พิเศษ',quantity:3,unit:'ตัว',job_order_variants:[{size_label:'CUSTOM-8XL',qty:3}]}],job_files:[],job_status_history:[]}
const items=renderToStaticMarkup(React.createElement(JobItems,{job:fixture,locked:false,onSaved:()=>{}}))
assert.ok(items.includes('value="12"'));assert.ok(items.includes('CUSTOM-8XL'));assert.ok(items.includes('value="ใบ"'))
const dialog=renderToStaticMarkup(React.createElement(JobDialog,{invoice:{id:'x',code:'INV-TEST'},onClose:()=>{},onCreated:()=>{}}))
assert.ok(dialog.includes('type="date"'));assert.ok(dialog.includes('role="dialog"'))
const detail=renderToStaticMarkup(React.createElement(JobDetail,{initialJob:fixture,currentRole:'owner'}))
assert.ok(detail.includes('แผนงานและสิ่งที่ต้องทำต่อ'));assert.ok(!detail.includes('Server Action / RLS'))
const stock=renderToStaticMarkup(React.createElement(Stock,{materials:[],onChanged:()=>{}}))
assert.ok(stock.includes('เบิกใช้ / คืนจากงาน'))
console.log('PASS component rendering: generic quantities, custom sizes, plan fields, invoice date dialog, stock actions')
if(process.argv.includes('--serve')){
  const cssDir='.next/static/chunks'
  const css=fs.existsSync(cssDir)?fs.readdirSync(cssDir).filter(f=>f.endsWith('.css')).map(f=>fs.readFileSync(path.join(cssDir,f),'utf8')).join('\n'):''
  const html=`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><body><main style="max-width:1100px;margin:24px auto;padding:16px"><p style="padding:12px;background:#fff3cd">ตัวอย่างทดสอบหน้าจอ — ข้อมูลสมมติ ปุ่มไม่บันทึกข้อมูล</p>${detail}<hr style="margin:30px 0">${items}<hr style="margin:30px 0">${stock}</main></body></html>`
  require('node:http').createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html)}).listen(3212,'127.0.0.1',()=>console.log('Visual fixture: http://127.0.0.1:3212'))
}
