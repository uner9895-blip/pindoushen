import {assert} from './model.js'
import {productionMatrix} from './production.js'

const maxArchive=48*1024*1024,maxEntry=16*1024*1024
const crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let bit=0;bit<8;bit++)n=(n&1)?(n>>>1)^0xedb88320:n>>>1
 return n>>>0
})
export function crc32(bytes){
 let crc=0xffffffff
 for(const b of bytes)crc=(crc>>>8)^crcTable[(crc^b)&255]
 return (crc^0xffffffff)>>>0
}
export function selectZipFiles(bytes,include=name=>/\.(?:csv|png|jpe?g)$/i.test(name)){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const word=p=>view.getUint16(p,true),long=p=>view.getUint32(p,true)
 let end=bytes.length-22
 for(;end>=Math.max(0,bytes.length-65557);end--)if(long(end)===0x06054b50 && end+22+word(end+20)===bytes.length)break
 assert(end>=0 && end>=bytes.length-65557 && long(end)===0x06054b50,'没有有效 ZIP 目录')
 const count=word(end+10)
 assert(!word(end+4)&&!word(end+6)&&word(end+8)===count&&count<=1024,'不支持分卷、ZIP64 或超大目录')
 let offset=long(end+16),expanded=0
 const entries=[]
 for(let i=0;i<count;i++){
   assert(offset+46<=end&&long(offset)===0x02014b50,'ZIP 目录损坏')
   const flags=word(offset+8),method=word(offset+10),crc=long(offset+16),packed=long(offset+20),size=long(offset+24)
   const names=word(offset+28),start=long(offset+42),next=offset+46+names+word(offset+30)+word(offset+32)
   assert(next<=end,'ZIP 条目越界')
   const raw=bytes.subarray(offset+46,offset+46+names)
   let name;try{name=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{name=new TextDecoder('gbk').decode(raw)}
   name=name.replaceAll('\\','/')
   offset=next
   if(!/\.(?:csv|png|jpe?g|json)$/i.test(name)||/(^|\/)(__MACOSX|\.[^/]+)(\/|$)/.test(name))continue
   if(!include(name))continue
   expanded+=size;assert(expanded<=64*1024*1024&&size<=maxEntry,'制作包解压后超出本地处理范围')
   assert(!(flags&1)&&[0,8].includes(method),'不支持加密或该压缩方式')
   assert(start+30<=bytes.length&&long(start)===0x04034b50,'ZIP 文件头损坏')
   const data=start+30+word(start+26)+word(start+28)
   assert(data+packed<=bytes.length,'ZIP 数据不完整')
   entries.push({name,size,crc,method,bytes:bytes.subarray(data,data+packed)})
 }
 return entries
}
export async function unpack(entry){
 let stream=new Blob([entry.bytes]).stream()
 if(entry.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
 const reader=stream.getReader(),out=new Uint8Array(entry.size);let pos=0
 try{for(;;){const {value,done}=await reader.read();if(done)break
 if(pos+value.length>out.length){await reader.cancel();throw Error('ZIP 解压长度异常')}
 out.set(value,pos);pos+=value.length}}
 finally{reader.releaseLock()}
 assert(pos===entry.size&&crc32(out)===entry.crc,'ZIP 文件完整性校验失败：'+entry.name)
 return out
}
function choose(entries,score,description){
 if(!entries.length)return null
 const sorted=entries.map(e=>[score(e),e]).sort((a,b)=>b[0]-a[0])
 assert(sorted.length===1||sorted[0][0]>sorted[1][0],'存在多个可能的'+description+'：'+sorted.slice(0,3).map(x=>x[1].name).join('、')+'。请拆分单作品制作包或单独导入矩阵。')
 return sorted[0][1]
}
export function decodeCSV(bytes){
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{return new TextDecoder('gb18030',{fatal:true}).decode(bytes)}
}
export async function importPackage(file,palette,known,mode){
 assert(file.size<=maxArchive,'ZIP 超过 48 MiB')
 const entries=selectZipFiles(new Uint8Array(await file.arrayBuffer()))
 const matrices=[];let reason=''
 for(const entry of entries.filter(e=>/\.csv$/i.test(e.name)&&!/(?:统计|用量|清单|色卡|usage|palette|legend|counts)/i.test(e.name))){
   const bytes=await unpack(entry)
   try{const p=productionMatrix(decodeCSV(bytes),palette,known,mode);matrices.push({name:entry.name,p})}
   catch(error){if(/matrix|矩阵|逐格/i.test(entry.name))throw error;reason=error.message}
 }
 const main=choose(matrices,e=>(/全图|完整矩阵|原始逐格|full/i.test(e.name)?5:0)+(/matrix|矩阵|逐格/i.test(e.name)?2:0)-(/分区|tile/i.test(e.name)?3:0),'矩阵')
 assert(main,'包内没有有效矩阵 CSV。'+reason)
 const dir=s=>s.slice(0,s.lastIndexOf('/')+1)
 const stem=s=>s.split('/').pop().replace(/\.[^.]+$/,'').replace(/(?:[-_ ]?(?:matrix|preview|矩阵|总图|预览|逐格))+$/ig,'')
 const pic=choose(entries.filter(e=>/\.(?:png|jpe?g)$/i.test(e.name)&&!/(?:分区|用量|导航|色样|tile[-_ ]?\d|色卡|palette|legend)/i.test(e.name)),e=>(dir(e.name)===dir(main.name)?2:0)+(/preview|预览|无编号/i.test(e.name)?4:0)+(stem(e.name)&&stem(e.name)===stem(main.name)?5:0),'预览图')
 const preview=pic?new Blob([await unpack(pic)],{type:/\.png$/i.test(pic.name)?'image/png':'image/jpeg'}):null
 return {project:main.p,matrixName:main.name,preview,previewName:pic?.name||''}
}
