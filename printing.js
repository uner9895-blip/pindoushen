import {paint} from './paint.js?g4'
import {describeDrawing} from './delivery.js'
import {pdfBuilder,archiveFiles,withPhotoDate} from './print-file.js?g6'

const pad=n=>String(n).padStart(2,'0')
export function divide(w,h,mode='auto',width=26,height=26){
  const mural=mode==='wall'&&w<=1040&&h<=1040
  function layout(nx,ny,fixed=false){
    if(nx>26||ny>26||nx*ny>(mural?400:100))throw Error('每套最多 100 区，横纵各不超过 26 区。请加大单区格数。')
    const split=(i,n,total,d)=>fixed?Math.min(i*d,total):Math.round(i*total/n)
    const parts=[]
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const x=split(i,nx,w,width),y=split(j,ny,h,height)
      parts.push({id:String.fromCharCode(65+j)+(i+1),x,y,w:split(i+1,nx,w,width)-x,h:split(j+1,ny,h,height)-y,
        index:parts.length,all:nx*ny})
    }
    return {nx,ny,parts}
  }
  if(mural){
    width=height=52
    return [layout(Math.ceil(w/52),Math.ceil(h/52),true)]
  }
  const square=n=>layout(Math.min(n,w),Math.min(n,h))
  if(mode==='custom'){
    if(![width,height].every(v=>Number.isInteger(v)&&v>=1&&v<=208))throw Error('每区宽和高请输入 1 至 208 的整数')
    return [layout(Math.ceil(w/width),Math.ceil(h/height),true)]
  }
  if(mode==='auto')return Math.max(w,h)>130?[square(4),square(8)]:Math.max(w,h)>91&&Math.min(w,h)>2?[square(2),square(4)]:[square(2)]
  return [square(Number(mode))]
}
export function picture(d){
  const {w,h}=d.meta
  const swatches=new Map(d.legend.map(q=>[q.code,q.hex]))
  const full=document.createElement('canvas');full.width=w;full.height=h
  const g=full.getContext('2d')
  const pixels=g.createImageData(w,h),a=pixels.data
  const rgb=new Map([...swatches].map(([id,hex])=>[id,parseInt(hex.slice(1),16)]))
  let k=0
  for(const row of d.rows)for(const id of row){
    const n=id===null?0xffffff:rgb.get(id)
    a[k++]=n>>>16;a[k++]=(n>>>8)&255;a[k++]=n&255;a[k++]=255
  }
  g.putImageData(pixels,0,0)
  return (c,l,t,width,height,parts=[],active=null)=>{
    const z=Math.min(width/w,height/h)
    const x=l+(width-z*w)/2,y=t+(height-z*h)/2
    c.save();c.imageSmoothingEnabled=false
    c.drawImage(full,x,y,w*z,h*z)
    c.strokeStyle='#535c5c';c.lineWidth=3;c.strokeRect(x,y,w*z,h*z)
    for(const p of parts){
      const a=x+p.x*z,b=y+p.y*z,u=p.w*z,v=p.h*z
      if(active&&p!==active){c.fillStyle='#10181d80';c.fillRect(a,b,u,v)}
      c.strokeStyle='#ffffffb3';c.lineWidth=active?3:5;c.strokeRect(a,b,u,v)
      c.strokeStyle='#0e2433be';c.lineWidth=active?1:2;c.strokeRect(a,b,u,v)
      if(!active){
        const size=Math.min(67,v*.44,u/(p.id.length+1))
        c.fillStyle='#0e222bda';c.fillRect(a+u/2-1.38*size,b+v/2-.7*size,size*2.76,size*1.4)
        c.fillStyle='#fff';c.font='700 '+size+'px Arial';c.textAlign='center';c.textBaseline='middle'
        c.fillText(p.id,a+u/2,b+v/2)
      }
    }
    if(active){
      const p=active,a=x+p.x*z,b=y+p.y*z,u=p.w*z,v=p.h*z
      c.lineWidth=14;c.strokeStyle='#fff';c.strokeRect(a,b,u,v)
      c.lineWidth=8;c.strokeStyle='#d33c23';c.strokeRect(a,b,u,v)
    }
    c.restore()
    return parts.map(a=>({x:x+a.x*z,y:y+a.y*z,width:a.w*z,height:a.h*z}))
  }
}

// Keep the artwork separate from the watermark. Only unoccupied cells and the footer are transparent.
async function transparent(d){
  const {w,h}=d.meta
  const k=Math.min(64,Math.floor(2496/Math.max(w,h)))
  const c=document.createElement('canvas')
  c.width=Math.max(600,w*k);c.height=h*k+180
  const g=c.getContext('2d')
  const colors=new Map(d.legend.map(s=>[s.code,s.hex]))
  const left=Math.floor((c.width-w*k)/2)
  for(const [r,row] of d.rows.entries())for(const [col,key] of row.entries()){
    if(key===null)continue
    g.fillStyle=colors.get(key)
    g.fillRect(left+col*k,r*k,k,k)
  }
  const mark=new Image()
  mark.src=d.watermark;await mark.decode()
  g.drawImage(mark,c.width-354,c.height-160,314,140)
  const blob=await new Promise(done=>c.toBlob(done,'image/png'))
  c.width=c.height=1
  if(!blob)throw Error('设备内存不足，请先保存草稿再重试。')
  return {blob}
}

export function pagesFor(d,plans,total,locate=picture(d)){
  const {w,h}=d.meta,direction=d.direction,wall=Math.max(w,h)>208
  const neutral=direction==='normal'?'正向':'镜像'
  const illustration=title=>async()=>{
    const links=[]
    const image=await paint({...d,illustrate:{title,paint(c,W,H,label){
    const nav=title==='分区导航'
    label(neutral+'  /  '+(nav?'点击分区前往对应页':'无编号效果图'),130,331,58,{weight:700})
    if(nav){
      for(const [i,text] of (wall?['01  效果预览','03  用量清单']:['03  色号总图','04  用量清单']).entries()){
        const x=1510+i*630
        c.fillStyle='#174a46';c.fillRect(x,254,568,143)
        label(text,x+284,325,53,{weight:700,align:'center',color:'#ffffff'})
        links.push({x,y:254,width:568,height:143,page:wall?(i?3:1):3+i})
      }
    }
    const zone=nav?plans.length:1,gap=(H-680)/zone
    for(let i=0;i<zone;i++){
      const top=438+gap*i
      if(nav)label(plans[i].parts.length+' 区  ·  '+plans[i].ny+' 行 × '+plans[i].nx+' 列',138,top+28,45)
      const spots=locate(c,148,top+(nav?110:0),W-296,gap-(nav?185:30),nav?plans[i].parts:[])
      for(const spot of spots)links.push({...spot,page:links.length+(wall?2:3)})
    }
    label(nav?(plans.length>1?'不同分法只拼一套。':'')+'PDF 内点区号跳转，点各页页眉返回。缩略图红框标出本区。':'按实际色号绘制，空位留白。实物颜色请以手中拼豆为准。',136,H-114,44)
    }}})
    return {...image,links}
  }
  const pages=[
    {key:'cover',file:'00_封面.png',draw:illustration('效果预览')},
    {key:'preview',file:'01_透明预览.png',draw:()=>transparent(d)},
    {key:'total',file:'02_高清色号总图.png',draw:()=>({blob:total})},
    {key:'list',file:'03_色号用量清单.png',draw:()=>paint({...d,listOnly:true})},
    {key:'map',file:'04_分区导航.png',draw:illustration('分区导航')}
  ]
  for(const [n,plan] of plans.entries())for(const tile of plan.parts){
    const {x,y,w:width,h:height,id,index,all}=tile
    const label=all+'区 · '+id+'　行 '+(y+1)+'–'+(y+height)+'，列 '+(x+1)+'–'+(x+width)
    const file=pad(6+n)+'_'+all+'分区/'+String(index+1).padStart(all>99?3:2,'0')+'_'+id+'.png'
    pages.push({file,key:'tile',tile,label,draw(){
      const rows=d.rows.slice(y,y+height).map(row=>row.slice(x,x+width))
      const counts=new Map()
      for(const row of rows)for(const code of row)if(code!==null)counts.set(code,1+(counts.get(code)||0))
      const legend=d.legend.filter(s=>counts.has(s.code)).map(s=>({...s,n:counts.get(s.code)}))
      const meta={...d.meta,w:width,h:height,colors:legend.length,beads:legend.reduce((n,r)=>n+r.n,0)}
      return paint({...d,meta,rows,legend,section:{...tile,locate:(...args)=>locate(...args,plan.parts,tile)}})
    }})
  }
  return pages
}

export function edition(source,dir){
  const rows=dir==='normal'?source.rows:source.rows.map(r=>r.slice().reverse())
  const sheet=describeDrawing({...source,rows},source.palette)
  return {...sheet,direction:dir,portable:true,watermark:source.watermark}
}
export function coordinateCSV(d){
  return '\ufeff'+[['行/列',...d.rows[0].map((_,i)=>i+1)],...d.rows.map((row,i)=>[i+1,...row])].map(r=>r.join(',')).join('\r\n')
}
export function packPanel({desk,data,download}){
  const q=id=>desk.querySelector('#mk-'+id)
  const trigger=document.createElement('button')
  trigger.id='mk-more';trigger.textContent='分区 · PDF · 制作包';trigger.className='primary'
  q('receipt').querySelector('.mk-actions').prepend(trigger)
  const kit=document.createElement('dialog')
  kit.id='packPanel';kit.setAttribute('aria-labelledby','packTitle')
  kit.innerHTML=`<div class="mk-caption"><h2 id="packTitle">分区与打印</h2><button id="packBack">返回总图 ×</button></div>
  <div class="kitGrid">
  <div><div class="mapView"><canvas aria-label="点分区选择要下载的区域"></canvas><div id="mapKeys"></div></div>
  <div id="areaText"></div></div>
  <div class="kitSettings">
  <label>方向<select id="packFace"><option value="normal">正向</option><option value="mirror">镜像</option></select></label>
  <label>分区<select id="packMode"><option value="auto">按图纸推荐</option><option value="2">2 × 2 分区</option><option value="4">4 × 4 分区</option><option value="8">8 × 8 分区</option><option value="custom">自定义每区宽高</option></select></label>
  <div id="customBox" hidden><label>列<input type="number" id="partW" min="1" max="208" value="26"></label><label>行<input type="number" id="partH" min="1" max="208" value="26"></label></div>
  <label>选区<select id="whichPart"></select></label>
  <p id="sheetCount"></p>
  <div class="kitLinks"><button data-kind="preview">无编号预览</button><button data-kind="map">分区导航</button><button data-kind="tile">当前分区图</button><button data-kind="parts">全部分区 ZIP</button></div>
  <label class="verifyRelease"><input type="checkbox" id="packChecked">我已核对总图和色号，可以打包</label>
  <div class="kitLinks"><button data-kind="pdf" class="primary">打印 PDF</button><button data-kind="zip" class="primary">完整制作包</button></div>
  <p id="kitNote"></p></div></div>
  <div id="packStatus" role="status"></div><button hidden id="stopPack">取消生成</button>`
  desk.append(kit)
  const $=id=>kit.querySelector('#'+id)
  const allButtons=[...kit.querySelectorAll('[data-kind]')]
  const grid=kit.querySelector('.kitGrid'),status=$('packStatus')
  let source,side,plans,pages,tiles,ready=false,abort
  const canvas=kit.querySelector('canvas'),tile=()=>tiles[Number($('whichPart').value)]
  const show=()=>{
    const {w,h}=side.meta
    const selected=tile(),t=selected.tile
    const map=$('mapKeys')
    const slice=plans.find(s=>s.parts.includes(t)).parts
    const scale=850/Math.max(w,h)
    canvas.width=w*scale;canvas.height=h*scale
    picture(side)(canvas.getContext('2d'),0,0,canvas.width,canvas.height,slice,t)
    map.replaceChildren()
    for(const a of slice){
      const b=document.createElement('button')
      b.textContent=a.id;b.setAttribute('aria-pressed',String(a===t));b.setAttribute('aria-label','选择 '+a.id)
      b.style.cssText='left:'+100*a.x/w+'%;top:'+100*a.y/h+'%;width:'+100*a.w/w+'%;height:'+100*a.h/h+'%'
      b.onclick=()=>{$('whichPart').value=tiles.findIndex(v=>v.tile===a);show()}
      map.append(b)
    }
    map.parentElement.style.aspectRatio=w+'/'+h
    map.parentElement.style.setProperty('--ratio',String(w/h))
    $('areaText').textContent=selected.label
  }
  function configure(){
    ready=false
    const custom=$('packMode').value==='custom'
    $('customBox').hidden=!custom
    try{
      if($('packFace').value==='mirror'&&!source.back)throw Error('请先核对正向图，再生成镜像。')
      side=edition(source,$('packFace').value)
      const {w,h}=side.meta
      plans=divide(w,h,$('packMode').value,$('partW').valueAsNumber,$('partH').valueAsNumber)
      pages=pagesFor(side,plans,side.direction==='normal'?source.front:source.back)
      tiles=pages.filter(p=>p.tile)
      $('whichPart').replaceChildren(...tiles.map((a,i)=>new Option(a.label,i)))
      $('sheetCount').textContent=plans.map(a=>a.parts.length+' 区').join(' ＋ ')+' · PDF 共 '+(tiles.length+4)+' 页，点目录跳到分区。'
      $('kitNote').textContent=source.back?'每次只下载所选方向。需要另一份，切换方向再下载。':'当前仅正向。作品不含文字时，可返回总图勾选生成镜像。'
      ready=true;status.textContent='';show()
    }catch(e){status.textContent=e.message;$('whichPart').replaceChildren();$('mapKeys').replaceChildren();$('areaText').textContent='';$('sheetCount').textContent='';canvas.width=1}
    sync()
  }
  function sync(){
    for(const b of allButtons)b.disabled=!ready||(['zip','pdf','parts'].includes(b.dataset.kind)&&!$('packChecked').checked)
  }
  for(const id of ['packMode','partW','partH','packFace'])$(id).oninput=configure
  $('packFace').oninput=()=>{$('packChecked').checked=false;configure()}
  $('packChecked').onchange=sync;$('whichPart').onchange=show
  trigger.onclick=()=>{
    source=data()
    $('packFace').disabled=$('packFace').options[1].disabled=!source.back
    $('packFace').value=source.side==='镜像'?'mirror':'normal'
    $('packMode').value='auto';$('packChecked').checked=false
    configure();kit.showModal()
  }
  $('packBack').onclick=()=>kit.close()
  kit.onclose=()=>{source=side=pages=plans=tiles=null}
  $('stopPack').onclick=()=>abort?.abort()
  kit.oncancel=e=>{if(abort){e.preventDefault();abort.abort()}}
  q('review').addEventListener('close',()=>{abort?.abort();kit.close()})
  q('proof').addEventListener('click',()=>{
    const intent=desk.dataset.exportIntent
    delete desk.dataset.exportIntent
    if(!intent||intent==='total'||intent==='list')return
    const observer=new MutationObserver(()=>{
      if(!q('receipt').hidden||!q('review').open){
        observer.disconnect()
        if(q('review').open){trigger.click();kit.querySelector('[data-kind="'+intent+'"]')?.focus()}
      }
    })
    observer.observe(q('receipt'),{attributes:true,attributeFilter:['hidden']})
    observer.observe(q('review'),{attributes:true,attributeFilter:['open']})
  })
  for(const b of allButtons)b.onclick=async()=>{
    if(abort||!ready)return
    const kind=b.dataset.kind
    abort=new AbortController()
    const {signal}=abort
    grid.inert=true;$('stopPack').hidden=false;$('packBack').disabled=true;q('return').disabled=true
    let bytes=0
    try{
      const {meta:{w,h},direction}=side
      const name=source.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')+'_'+w+'×'+h
      const selected=kind==='tile'?tile():pages.find(p=>p.key===kind)
      const face=direction==='normal'?'正向':'镜像'
      status.textContent='正在本机绘制…'
      if(selected){
        const page=await selected.draw()
        signal.throwIfAborted()
        download(page.blob,name+'_'+face+'_'+(selected.tile?selected.tile.all+'分区_':'')+selected.file.split('/').at(-1))
      }else{
        const entries=[]
        const time=Date.now(),pdf=kind==='parts'?null:await pdfBuilder(tiles.length+4)
        const get=key=>pages.find(page=>page.key===key)
        const batch=kind==='parts'?[get('map'),...tiles]:[get('cover'),get('map'),get('total'),get('list'),...tiles]
        if(kind==='zip')batch.splice(1,0,get('preview'))
        const order=pages.map(page=>page.file).sort()
        for(const [i,page] of batch.entries()){
          signal.throwIfAborted()
          status.textContent=face+'　'+(i+1)+' / '+batch.length+'　'+(page.label||page.file.slice(3,-4))
          await new Promise(done=>setTimeout(done,8))
          const item=await page.draw()
          signal.throwIfAborted()
          bytes+=item.blob.size*(kind==='zip'?2:1)
          if(bytes>240*1024**2)throw Error('整包过大，请单独下载 PDF 或分区图。')
          if(pdf&&page.key!=='preview'){
            const links=item.links?.length?item.links:[{x:0,y:0,width:1800,height:175,page:2}]
            await pdf.add(item.blob,links)
          }
          if(kind!=='pdf'){
            const date=new Date(time-order.indexOf(page.file)*3000)
            entries.push([page.file,await withPhotoDate(item.blob,date),date])
          }
        }
        if(pdf){
          signal.throwIfAborted()
          const file=pdf.finish()
          if(kind==='pdf')download(file,name+'_'+face+'_高清打印全套.pdf')
          else{
            const project={name:source.name,reference:source.reference,rows:side.rows,format:'pds-curator/1',direction}
            entries.push(['05_'+face+'_高清打印全套.pdf',file,new Date(time)],
              ['08_逐格数据/逐格矩阵.csv',new Blob([coordinateCSV(side)]),new Date(time)],
              ['08_逐格数据/制图草稿.json',new Blob([JSON.stringify(project)]),new Date(time)])
          }
        }
        if(kind!=='pdf'){
          entries.sort(([a],[b])=>a<b?-1:a>b?1:0)
          status.textContent='正在检查并打包…'
          const zip=await archiveFiles(entries,signal)
          signal.throwIfAborted()
          download(zip,name+'_'+face+(kind==='parts'?'_分区':'_制作包')+'.zip')
        }
      }
      status.textContent='已生成，请查看浏览器下载列表。'
    }catch(e){status.textContent=signal.aborted?'已取消生成，原图纸未变。':e.message}
    finally{abort=null;grid.inert=false;$('stopPack').hidden=true;$('packBack').disabled=false;q('return').disabled=false}
  }
}
