export function assert(ok, msg) { if (!ok) throw Error(msg) }
export function size(w,h,options) {
  const limit=options?.mural===true?1040:256
  assert([w,h].every(n=>Number.isInteger(n)&&n>=1&&n<=limit),'宽高须为 1–'+limit+' 的整数')
}
export const identity = c => JSON.stringify([c.paletteId,c.version,c.code])
export function temp(hex) {
  return {paletteId:'@screen',version:'1',code:hex.toUpperCase(),previewHEX:hex.toUpperCase(),name:'屏幕色',brand:'',series:'',diameter:'',source:'',verification:'unverified',available:false}
}
export function fresh(w=48,h=32,options) {
  size(w,h,options)
  return {format:'bead-grid/1',w,h,matrix:Array.from({length:h},()=>Array(w).fill(null)),palette:['#E9A169','#64BCAA','#A699DE','#D85B75','#F8EBCF','#354057'].map(temp),locks:[],undo:[],redo:[],tool:'画笔',selected:0,reference:'',candidate:''}
}
export function csv(rows) {return rows.map(row=>row.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n')}
export function parseCSV(s) {
  s=s.replace(/^\uFEFF/,'').replace(/\r?\n$/,'')
  let rows=[],row=[],v='',quoted=false
  for(let i=0;i<s.length;i++){let c=s[i]
    if(c==='"'){if(quoted&&s[i+1]==='"'){v+='"';i++}else quoted=!quoted}
    else if(!quoted&&(c===','||c==='\n')){row.push(v);v='';if(c==='\n'){rows.push(row);row=[]}}
    else if(c!=='\r'||quoted)v+=c
  }
  assert(!quoted,'CSV 引号未闭合');row.push(v);rows.push(row);return rows
}
export function catalogReference(c){return c?.catalogReference===true||c?.paletteId==='mard-264-reference'}
export function beadCode(c) {
  if (c?.verification !== 'verified') return null
  const fields = [c.paletteId,c.version,c.brand,c.series,c.diameter,c.source]
  if (!fields.every(v=>typeof v==='string' && v.trim()) || c.paletteId.trim().toLowerCase()==='@screen') return null
  return typeof c.code==='string' && /^[a-z0-9-]+$/i.test(c.code) ? c.code : null
}
export function labelInk(hex) {
  const [r,g,b]=hex.slice(1).match(/../g).map(pair=>{
    const v=parseInt(pair,16)/255
    return v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4
  })
  return .2126*r+.7152*g+.0722*b>.179 ? '#000' : '#fff'
}
export function checkColor(c){
  for(const k of ['paletteId','brand','series','diameter','version','code','name','previewHEX','source','verification'])assert(typeof c?.[k]==='string','色卡缺少字段 '+k)
  assert(c.paletteId.trim()&&c.version.trim()&&c.code.trim()&&/^#[a-f0-9]{6}$/i.test(c.previewHEX),'色卡标识或 HEX 无效')
  assert(['verified','unverified'].includes(c.verification)&&typeof c.available==='boolean','核验状态或库存字段无效')
  if(c.verification==='verified')assert(beadCode(c),'已核验项须有真实来源、系列、豆径与字母数字色号')
  return c
}
export function validate(p,options){
  assert(p?.format==='bead-grid/1','工程版本不支持');size(p.w,p.h,options)
  p.palette.forEach(checkColor)
  assert(new Set(p.palette.map(identity)).size===p.palette.length,'重复色卡键')
  let valid=v=>v===null||Number.isInteger(v)&&v>=0&&v<p.palette.length
  assert(p.matrix.length===p.h&&p.matrix.every(r=>Array.isArray(r)&&r.length===p.w&&r.every(valid)),'矩阵尺寸或色键错误')
  let pos=i=>Number.isInteger(i)&&i>=0&&i<p.w*p.h
  assert(Array.isArray(p.locks)&&p.locks.every(pos),'锁定位置错误')
  for(let stack of [p.undo,p.redo])assert(Array.isArray(stack)&&stack.every(op=>Array.isArray(op)&&op.every(d=>Array.isArray(d)&&d.length===3&&pos(d[0])&&d.slice(1).every(valid))),'历史记录无效')
  assert(p.selected!==null&&valid(p.selected)&&['画笔','擦除','吸管','框选','平移'].includes(p.tool),'未知工具或画笔')
  for(let src of [p.reference,p.candidate])assert(src===''||/^data:image\/(png|jpeg);base64,[a-z0-9+/=]+$/i.test(src),'图片必须嵌入工程')
  return p
}
export function stats(p){let counts=new Map();for(const row of p.matrix)for(const k of row)counts.set(k,(counts.get(k)||0)+1);return counts}
export function formal(p){
  const used=[...stats(p).keys()].filter(k=>k!==null).map(k=>p.palette[k])
  return used.length>0&&used.every(beadCode)&&new Set(used.map(c=>c.code)).size===used.length
}
export function matrixCSV(p){return csv(p.matrix.map(r=>r.map(k=>k===null?'':identity(p.palette[k]))))}
export function readMatrix(s,palette){
  const rows=parseCSV(s),p=fresh(rows[0].length,rows.length);p.palette=palette.slice()
  const keys=new Map(p.palette.map((c,i)=>[identity(c),i]))
  p.matrix=rows.map(row=>row.map(v=>{
    if(!v)return null
    if(keys.has(v))return keys.get(v)
    if(v.startsWith('[')){const [id,ver,code]=JSON.parse(v);if(id==='@screen'&&ver==='1'&&/^#[0-9a-f]{6}$/i.test(code)){const c=temp(code);keys.set(v,p.palette.length);return p.palette.push(c)-1}}
    const hits=p.palette.map((c,i)=>c.code===v?i:-1).filter(i=>i>=0)
    assert(hits.length===1,'色号缺失或重名，请先导入对应版本色卡：'+v);return hits[0]
  }));return validate(p)
}
export function stroke(x,y,tx,ty,put){
  const n=Math.max(Math.abs(tx-x),Math.abs(ty-y),1)
  for(let i=0;i<=n;i++)put(Math.round(x+(tx-x)*i/n),Math.round(y+(ty-y)*i/n))
}
export function replay(p,op,forward){for(const [i,a,b] of (forward?op:[...op].reverse()))p.matrix[Math.floor(i/p.w)][i%p.w]=forward?b:a}
