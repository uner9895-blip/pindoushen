import {assert,csv,fresh,identity,parseCSV,temp,validate} from './model.js'

const indexed=(values,prefix)=>values.length>0&&values.every((v,i)=>new RegExp('^(?:'+prefix+')?0*'+(i+1)+'$','i').test(v.trim()))
const corner=/^(?:|行[\\/／列× x]*列|行号|row(?:[\\/ ]+col(?:umn)?)?|[YX][\\/][XY])$/i
export function cellsFromCSV(text,mode){
 assert(text.trim(),"CSV 文件为空")
 let rows=parseCSV(text).map(row=>row.map(v=>v.trim()))
 assert(rows.every(row=>row.length===rows[0].length),'CSV 行宽不一致，请检查缺列或多余逗号')
 if(mode==='raw')return rows
 const first=rows[0], body=rows.slice(1)
 const cornerHeader=first.length>1&&(corner.test(first[0])||/^行号\s*[\/／]\s*列号$/.test(first[0]))&&indexed(first.slice(1),'C|列')&&body.length
 if(cornerHeader){
   assert(indexed(body.map(r=>r[0]),'R|行'),'行坐标缺失、重复或不连续')
   rows=body.map(r=>r.slice(1))
 }else if(mode==='columns'){
   assert(body.length && indexed(first,'C|列'),'列坐标必须从 1 连续递增');rows=body
 }else if(mode==='rows'){
   assert(first.length>1 && indexed(rows.map(r=>r[0]),'R|行'),'行坐标必须从 1 连续递增');rows=rows.map(r=>r.slice(1))
 }else if(first.length>1 && first[0] && corner.test(first[0])){
   throw Error('坐标表头不完整，请检查起点、重复编号或缺列')
 }else if((body.length && indexed(first,'C|列')) || (first.length>1 && indexed(rows.map(r=>r[0]),'R|行'))){
   throw Error('首行或首列可能也是色号，请在 CSV 坐标中选择数据或对应坐标形式')
 }
 return rows
}
export function productionMatrix(text,palette,known=palette,mode){
 const rows=cellsFromCSV(text,mode),p=fresh(rows[0].length,rows.length)
 p.palette=structuredClone(palette);p.originalCodes=true
 const keys=new Map(p.palette.map((c,i)=>[identity(c),i])),byCode=new Map()
 for(const c of known){const list=byCode.get(c.code)||[];list.push(c);byCode.set(c.code,list)}
 const add=c=>{const id=identity(c);if(!keys.has(id)){keys.set(id,p.palette.length);p.palette.push(c)}return keys.get(id)}
 const memo=new Map()
 function resolve(value){
   if(!value||['空位','空','-'].includes(value))return null
   if(memo.has(value))return memo.get(value)
   let key
   if(keys.has(value))key=keys.get(value)
   else if(value.startsWith('[')){
     const tuple=JSON.parse(value);assert(Array.isArray(tuple)&&tuple.length===3&&tuple.every(s=>typeof s==='string'&&s),'内部色键无效')
     const [id,version,code]=tuple
     if(id==='@screen'&&/^#[a-f\d]{6}$/i.test(code))key=add(temp(code))
     else key=add({...temp('#99988C'),paletteId:id,version,code,name:'原始编号 '+code})
   }else{
     assert(/^(?:[A-Za-z0-9][A-Za-z0-9._-]{0,35}|#[A-Fa-f\d]{6})$/.test(value),'无法识别矩阵单元格「'+value+'」')
     const hits=byCode.get(value)||[];assert(hits.length<=1,'不同色卡存在同码 '+value+'，请指定所属色卡')
     key=add(hits[0]||(/^#/.test(value)?temp(value):{...temp('#99988C'),paletteId:'@pending',code:value,name:'原始编号 '+value}))
   }
   memo.set(value,key);return key
 }
 p.matrix=rows.map(row=>row.map(resolve));if(!p.palette.length)p.palette=[temp("#99988C")];return validate(p)
}
export function coordinateCSV(p){
 const codes=new Map()
 const rows=p.matrix.map((row,y)=>[y+1,...row.map(k=>{
   if(k===null)return ''
   const c=p.palette[k],previous=codes.get(c.code)
   assert(previous===undefined||previous===k,'存在跨色库同码，请使用内部矩阵 CSV')
   codes.set(c.code,k);return c.code
 })])
 return csv([['行/列',...Array.from({length:p.w},(_,x)=>x+1)],...rows])
}
