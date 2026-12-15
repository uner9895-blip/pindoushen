import {paint} from './paint.js'

export function describeDrawing({rows,name},palette){
  const counts=new Map()
  const w=rows[0].length,h=rows.length
  let beads=0
  for(const line of rows){
    if(line.length!==w)throw Error('行列不齐')
    for(const code of line)if(code!==null){
      counts.set(code,(counts.get(code)||0)+1);beads++
    }
  }
  const legend=palette.filter(c=>counts.has(c.code)).map(c=>({code:c.code,hex:c.previewHEX,n:counts.get(c.code)}))
  if(!beads||counts.size!==legend.length)throw Error('请先检查空位和未识别色号')
  return {meta:{w,h,beads,colors:legend.length,name},legend,rows,sheet:true,asBlob:true}
}
export async function listImage(drawing,palette,watermark){
  return (await paint({...describeDrawing(drawing,palette),watermark,listOnly:true,direction:'normal'})).blob
}

export async function a4Image(source){
  const img=await createImageBitmap(source)
  const sheet=document.createElement('canvas'),landscape=img.width>img.height
  sheet.width=landscape?3508:2480;sheet.height=landscape?2480:3508
  const c=sheet.getContext('2d',{alpha:false})
  c.fillStyle='#fff';c.fillRect(0,0,sheet.width,sheet.height)
  const k=Math.min((sheet.width-128)/img.width,(sheet.height-128)/img.height)
  c.imageSmoothingQuality='high'
  c.drawImage(img,(sheet.width-img.width*k)/2,(sheet.height-img.height*k)/2,img.width*k,img.height*k)
  img.close()
  const blob=await new Promise(done=>sheet.toBlob(done,'image/png'))
  sheet.width=sheet.height=1
  if(!blob)throw Error('当前设备无法保存 A4 图片，请使用原尺寸总图')
  // Write a single PNG pHYs chunk at 300 dpi (11,811 pixels/metre).
  const bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer)
  const size=new Uint8Array(21),v=new DataView(size.buffer)
  v.setUint32(0,9);v.setUint32(4,0x70485973)
  v.setUint32(8,11811);v.setUint32(12,11811);size[16]=1
  let crc=-1
  for(let i=4;i<17;i++){
    crc^=size[i]
    for(let bit=0;bit<8;bit++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1
  }
  v.setUint32(17,~crc)
  const pieces=[bytes.subarray(0,33),size]
  for(let at=33;at<bytes.length;){
    const end=at+view.getUint32(at)+12
    if(view.getUint32(at+4)!==0x70485973)pieces.push(bytes.subarray(at,end))
    at=end
  }
  return new Blob(pieces,{type:'image/png'})
}
