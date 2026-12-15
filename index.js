import {setupCoach} from './coach.js?g2'
import {createDesk} from './creator.js?g3'
import {describeDrawing} from './delivery.js'
import {paint} from './paint.js'

const $=sel=>document.querySelector(sel)
const mark='./brand.png'
async function json(file){
  const r=await fetch(file)
  if(!r.ok)throw Error('资源加载失败')
  return r.json()
}

// Decode in strips: compare both directions without two full canvas readbacks.
async function verify(a,b,base){
  const left=await createImageBitmap(a.blob)
  let right
  const sheet=document.createElement('canvas')
  try{
    right=await createImageBitmap(b.blob)
    if(left.width!==right.width||left.height!==right.height||a.width!==left.width||a.height!==left.height)throw Error('两张图尺寸不一致')
    const {x,y,step:d}=a.grid,{w,h}=base.meta
    const refs=new Map(base.legend.map(v=>[v.code,parseInt(v.hex.slice(1),16)]))
    sheet.width=w*d;sheet.height=d*2
    const ctx=sheet.getContext('2d',{alpha:false,willReadFrequently:true})
    for(let r=0;r<h;r++){
      ctx.drawImage(left,x,y+r*d,w*d,d,0,0,w*d,d)
      ctx.drawImage(right,x,y+r*d,w*d,d,0,d,w*d,d)
      const raw=ctx.getImageData(0,0,w*d,d*2).data
      const pixels=new Uint32Array(raw.buffer)
      for(let c=0;c<w;c++){
        const p=c*d,q=w*d*d+(w-1-c)*d,k=base.rows[r][c],start=p+4*w*d+4
        const rgb=raw[start*4]*65536+raw[start*4+1]*256+raw[start*4+2]
        if(rgb!==(k?refs.get(k):0xffffff))throw Error('第 '+(r+1)+' 行第 '+(c+1)+' 列色样不一致')
        let ink=false
        for(let dy=4;dy<d-4;dy++)for(let dx=4;dx<d-4;dx++){
          const i=dy*w*d+dx
          if(pixels[p+i]!==pixels[q+i])throw Error('正向和镜像的图案不一致')
          if(pixels[p+i]!==pixels[start])ink=true
        }
        if(ink!==!!k)throw Error('存在空格或色号异常，请核对')
      }
      if(r%26===25)await new Promise(done=>requestAnimationFrame(done))
    }
  }finally{left.close();right?.close();sheet.width=sheet.height=1}
}
function printing({colors,fingerprint}){
  let proof
  return async(action,data)=>{
    if(action==='/proof'){
      proof=null
      if(data.reference!==fingerprint)throw Error('色卡不匹配')
      const drawing=describeDrawing(data,colors)
      const base={...drawing,watermark:mark,portable:true}
      const a=await paint({...base,direction:'normal'})
      proof={base,a}
      return a.blob
    }
    if(action==='/mirror'&&proof&&data.checked&&data.withoutText){
      const {base,a}=proof
      const rows=base.rows.map(row=>row.slice().reverse())
      const b=await paint({...base,rows,direction:'mirror'})
      await verify(a,b,base)
      return b.blob
    }
    throw Error('请先核对正向总图')
  }
}
let desk,opened,opening
function route(){
  const library=location.hash==='#gallery'
  if(library)$('#maker')?.close()
  else if(desk&&!$('#maker').open){desk.open();opened=true}
}
function open(){
  if(desk){if(location.hash==='#gallery')location.hash='make';route();return}
  if(opening)return
  opening=true
  $('#notice').textContent='正在准备画布…'
  Promise.all([json('./swatches.json'),fetch('./creator.html?g2').then(r=>{if(!r.ok)throw Error();return r.text()})]).then(async([table,html])=>{
    const bytes=table.colors.map(c=>[c.code,c.previewHEX,c.membership].join(',')+'\n').join('')
    const sha=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes))
    if(Array.from(new Uint8Array(sha),n=>n.toString(16).padStart(2,'0')).join('')!==table.fingerprint)throw Error('色库校验失败')
    desk=await createDesk({...table,html,publicSite:true,watermark:mark},printing(table))
    setupCoach(table.colors)
    $('#maker').addEventListener('close',()=>{if(opened&&location.hash!=='#gallery')location.hash='gallery'})
    $('#notice').textContent=''
    route()
  }).catch(()=>{$('#notice').textContent='画布资源未完整载入，请检查网络后点「开始制图」重试。'}).finally(()=>{opening=false})
}
let works=[]
function renderList(){
  const text=$('#query').value.trim().toLowerCase().replace(/[×X]/g,'x')
  const list=works.filter(w=>(w.name+w.size+w.series).toLowerCase().includes(text)&&(!$('#filter').value||$('#filter').value===w.series))
  $('#total').textContent=works.length?list.length+' 件':''
  const root=$('#shelf')
  root.replaceChildren()
  for(const w of list){
    const card=$('#entry').content.firstElementChild.cloneNode(true)
    const q=s=>card.querySelector(s)
    q('h2').textContent=w.name+(w.normal?'':' · 仅色表')
    q('small').textContent=w.size.includes('x')?w.size.replace('x',' × ')+' 格':w.size
    const cover=q('img');cover.src=w.thumb;cover.alt=w.name+(w.normal?'色号总图':'色号清单')+'缩略图'
    q('.peek').href=w.normal||w.mirror||w.list
    for(const [k,label] of [['normal','正向总图'],['mirror','镜像总图'],['list','色号清单']]){
      if(!w[k])continue
      const a=document.createElement('a')
      a.textContent=label;a.href=w[k];a.download=w.name+'_'+w.size+'_'+label+'.png'
      q('.links').append(a)
    }
    root.append(card)
  }
  if(!list.length)root.textContent=works.length?'没找到这件作品，请换个关键词。':'图纸整理中'
}
async function gallery(){
  if(!works.length)try{
    works=await json('./catalog.json')
    for(const f of new Set(works.map(w=>w.series)))$('#filter').add(new Option(f,f))
    renderList()
  }catch{$('#shelf').textContent='图纸馆加载失败，请刷新重试。'}
}
$('#go').onclick=()=>{if(location.hash==='#gallery')location.hash='make';open()}
$('#query').oninput=$('#filter').onchange=renderList
window.addEventListener('hashchange',()=>{if(location.hash==='#gallery'){route();gallery()}else open()})
if(location.hash==='#gallery')gallery()
else open()
