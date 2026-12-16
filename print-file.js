// Browser-only subset of our existing offline atelier archive + PDF writers.
// No Android bridge, storage, account or original artwork is bundled.
import {assert} from './model.js'
const archiveLimit=256*1024*1024
const encoder=new TextEncoder()
const bytes=async blob=>new Uint8Array(await blob.arrayBuffer())
const rawText=s=>encoder.encode(s)
function crc32(data){
 let crc=0xffffffff
 for(const byte of data)crc=(crc>>>8)^table[(crc^byte)&255]
 return (crc^0xffffffff)>>>0
}
const table=Uint32Array.from({length:256},(_,n)=>{
 for(let bit=0;bit<8;bit++)n=(n&1)?(n>>>1)^0xedb88320:n>>>1
 return n
})
async function crcOf(blob,signal){
 let crc=0xffffffff
 const reader=blob.stream().getReader()
 try{
  for(;;){
   signal?.throwIfAborted()
   const {done,value}=await reader.read()
   if(done)break
   for(const byte of value)crc=(crc>>>8)^table[(crc^byte)&255]
  }
  return (crc^0xffffffff)>>>0
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
export async function archiveFiles(entries,signal){
 assert(entries.length>0&&entries.length<=1024,'ZIP 条目数量无效')
 const local=[],central=[]
 let position=0,centralSize=0
 for(const [name,blob,date] of entries){
  const key=encoder.encode(name),sum=await crcOf(blob,signal)
  function header(directory){
   const fixed=directory?46:30,buf=new Uint8Array(fixed+key.length),d=new DataView(buf.buffer)
   d.setUint32(0,directory?0x02014b50:0x04034b50,true)
   const delta=directory?2:0
   if(directory)d.setUint16(4,20,true)
   d.setUint16(4+delta,20,true);d.setUint16(6+delta,0x800,true)
   if(date){
    d.setUint16(10+delta,(date.getHours()<<11)|(date.getMinutes()<<5)|(date.getSeconds()>>1),true)
    d.setUint16(12+delta,((date.getFullYear()-1980)<<9)|((date.getMonth()+1)<<5)|date.getDate(),true)
   }
   d.setUint32(14+delta,sum,true);d.setUint32(18+delta,blob.size,true);d.setUint32(22+delta,blob.size,true)
   d.setUint16(26+delta,key.length,true)
   if(directory)d.setUint32(42,position,true)
   buf.set(key,fixed)
   return buf
  }
  const file=header(false),directory=header(true)
  local.push(file,blob);central.push(directory)
  position+=file.length+blob.size;centralSize+=directory.length
  assert(position+centralSize+22<=archiveLimit,'ZIP 超过本机 256 MiB 保存上限')
 }
 const end=new Uint8Array(22),d=new DataView(end.buffer)
 d.setUint32(0,0x06054b50,true);d.setUint16(8,entries.length,true);d.setUint16(10,entries.length,true)
 d.setUint32(12,centralSize,true);d.setUint32(16,position,true)
 return new Blob([...local,...central,end],{type:'application/zip'})
}
function pngChunk(type,data){
 const chunk=new Uint8Array(data.length+12),view=new DataView(chunk.buffer)
 view.setUint32(0,data.length)
 chunk.set(encoder.encode(type),4);chunk.set(data,8)
 view.setUint32(data.length+8,crc32(chunk.subarray(4,data.length+8)))
 return chunk
}

export async function withPhotoDate(blob,date){
 const head=new DataView(await blob.slice(0,33).arrayBuffer())
 assert(head.byteLength===33&&head.getUint32(0)===0x89504e47&&head.getUint32(12)===0x49484452,'相册图像的 PNG 文件头无效')
 const time=new Uint8Array(7)
 new DataView(time.buffer).setUint16(0,date.getUTCFullYear())
 time.set([date.getUTCMonth()+1,date.getUTCDate(),date.getUTCHours(),date.getUTCMinutes(),date.getUTCSeconds()],2)
 const two=n=>String(n).padStart(2,'0')
 const stamp=date.getFullYear()+':'+two(date.getMonth()+1)+':'+two(date.getDate())+' '+
  two(date.getHours())+':'+two(date.getMinutes())+':'+two(date.getSeconds())
 // PNG eXIf uses TIFF offsets. The three date tags share one local timestamp.
 const exif=new Uint8Array(88),tiff=new DataView(exif.buffer)
 tiff.setUint16(0,0x4949,true);tiff.setUint16(2,42,true);tiff.setUint32(4,8,true)
 tiff.setUint16(8,2,true);tiff.setUint16(38,2,true)
 function field(offset,tag,type,count,value){
  tiff.setUint16(offset,tag,true);tiff.setUint16(offset+2,type,true)
  tiff.setUint32(offset+4,count,true);tiff.setUint32(offset+8,value,true)
 }
 field(10,0x0132,2,20,68);field(22,0x8769,4,1,38)
 field(40,0x9003,2,20,68);field(52,0x9004,2,20,68)
 exif.set(encoder.encode(stamp),68)
 return new Blob([blob.slice(0,33),pngChunk('eXIf',exif),pngChunk('tIME',time),blob.slice(33)],{type:'image/png'})
}

// Chromium can emit an opaque RGB PNG. Its existing filtered scanline stream is a
// lossless PDF image with the PNG predictor, so PNG and PDF reuse the same rendered bytes.
async function pdfImage(canvas,pngBytes){
 const bw=canvas.width,bh=canvas.height
 const pngView=new DataView(pngBytes.buffer,pngBytes.byteOffset,pngBytes.byteLength)
 if(pngView.getUint32(16)===bw&&pngView.getUint32(20)===bh&&
   pngBytes[24]===8&&pngBytes[25]===2&&pngBytes[28]===0){
  const idat=[]
  for(let offset=8;offset+12<=pngBytes.length;){
   const size=pngView.getUint32(offset),tag=pngView.getUint32(offset+4)
   const end=offset+8+size
   if(end+4>pngBytes.length)break
   if(tag===0x49444154)idat.push(pngBytes.subarray(offset+8,end))
   if(tag===0x49454e44&&idat.length)return {
    compressed:await bytes(new Blob(idat)),
    predictor:' /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns '+bw+' >>',
   }
   offset=end+4
  }
 }
 const bitmap=await createImageBitmap(new Blob([pngBytes],{type:'image/png'}))
 const copy=document.createElement('canvas');copy.width=bw;copy.height=bh
 const ctx=copy.getContext('2d',{alpha:false});ctx.drawImage(bitmap,0,0);bitmap.close()
 const data=ctx.getImageData(0,0,bw,bh).data
 copy.width=copy.height=1
 const rgb=new Uint8Array(bw*bh*3)
 for(let pos=0,out=0;pos<data.length;pos+=4){
  rgb[out++]=data[pos];rgb[out++]=data[pos+1];rgb[out++]=data[pos+2]
 }
 const stream=new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))
 return {compressed:new Uint8Array(await new Response(stream).arrayBuffer()),predictor:''}
}

async function deflate(data){
 const stream=new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))
 return new Uint8Array(await new Response(stream).arrayBuffer())
}

export async function pdfBuilder(pageCount){
 const font=3+pageCount*3
 const chunks=[],offsets=[0]
 const images=new WeakMap()
 let length=0,pages=0
 function push(value){
  const part=typeof value==='string'?rawText(value):value
  length+=part.length;chunks.push(part)
 }
 function object(number,body,stream){
  offsets[number]=length
  push(number+' 0 obj\n'+body)
  if(stream){
   push('\nstream\n');push(stream);push('\nendstream')
  }
  push('\nendobj\n')
 }
 function imageObject(number,w,h,{compressed,predictor}){
  object(number,'<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+
   ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode'+predictor+' /Length '+compressed.length+' >>',compressed)
 }
 push('%PDF-1.4\n')
 push(Uint8Array.from([37,226,227,207,211,10]))
 object(1,'<< /Type /Catalog /Pages 2 0 R >>')
 object(2,'<< /Type /Pages /Count '+pageCount+' /Kids ['+
  Array.from({length:pageCount},(_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>')
 return {
  async add(blob,links=[],overlay=''){
   assert(pages<pageCount,'打印页数错误')
   const n=3+pages++*3
   // Mural boards reuse one header image. Only the grid, labels and locator change.
   const cached=images.get(blob)
   if(!cached){
    const pngBytes=await bytes(blob),head=new DataView(pngBytes.buffer)
    const canvas={width:head.getUint32(16),height:head.getUint32(20)}
    const image=await pdfImage(canvas,pngBytes)
    imageObject(n+2,canvas.width,canvas.height,image)
    images.set(blob,{...canvas,id:n+2})
   }else object(n+2,'null')
   const {width:bw,height:bh,id}=images.get(blob)
   const [w,h]=bw>bh*1.16?[841.89,595.28]:[595.28,841.89]
   const scale=Math.min((w-56)/bw,(h-56)/bh)
   const rw=bw*scale,rh=bh*scale
   const position=[rw,0,0,rh,(w-rw)/2,(h-rh)/2].map(v=>Number(v.toFixed(3))).join(' ')
   const layer=overlay?'\nq '+[scale,0,0,scale,(w-rw)/2,(h-rh)/2].map(v=>v.toFixed(6)).join(' ')+' cm\n'+overlay+'\nQ':''
   const draw=await deflate(rawText('q\n'+position+' cm\n/Im0 Do\nQ'+layer))
   // Coordinates originate in the image's top-left. PDF measures up from the page bottom.
   const annotations=links.map(({x,y,width,height,page})=>{
    assert(Number.isInteger(page)&&page>=1&&page<=pageCount&&x>=0&&y>=0&&width>0&&height>0&&x+width<=bw&&y+height<=bh,'PDF 目录跳转超出范围')
    const l=(w-rw)/2+x*scale,t=(h+rh)/2-y*scale
    const rect=[l,t-height*scale,l+width*scale,t].map(v=>v.toFixed(3)).join(' ')
    return '<< /Type /Annot /Subtype /Link /Rect ['+rect+'] /Border [0 0 0] /Dest ['+(3+(page-1)*3)+' 0 R /Fit] >>'
   })
   object(n,'<< /Type /Page /Parent 2 0 R /Annots ['+annotations.join(' ')+'] /MediaBox [0 0 '+w+' '+h+
    '] /Resources << /XObject << /Im0 '+id+' 0 R'+
    ' >> /Font << /F1 '+font+' 0 R >> >> /Contents '+(n+1)+' 0 R >>')
   object(n+1,'<< /Length '+draw.length+' /Filter /FlateDecode >>',draw)
  },
  finish(){
   assert(pages===pageCount,'打印页数不一致')
   object(font,'<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>')
   const end=length
   push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
   for(const offset of offsets.slice(1))push(String(offset).padStart(10,'0')+' 00000 n \n')
   push('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+end+'\n%%EOF\n')
   return new Blob(chunks,{type:'application/pdf'})
  },
 }
}
