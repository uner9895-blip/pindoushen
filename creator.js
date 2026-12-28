import {fresh,validate,stats,stroke,replay as replayArray,labelInk} from './model.js?g6'
import {photoCrop,photoGrid,photoCandidate,photoStyle} from './photo.js?g6'
import {listImage,a4Image} from './delivery.js'

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))

// Each mural edit stores a flat position and two 16-bit indices (65535 = empty).
// Keep blocks out of the draft format, and budget history by bytes as well as steps.
class Strokes {
  length=0
  blocks=[]
  push([at,was,next]){
    const i=this.length++,slot=i%4096
    if(!slot)this.blocks.push(new Uint32Array(8192))
    const block=this.blocks[i>>>12]
    block[slot*2]=at;block[slot*2+1]=((was??65535)<<16)|(next??65535)
  }
  apply(p,forward){
    for(let k=0;k<this.length;k++){
      const i=forward?k:this.length-1-k,b=this.blocks[i>>>12],j=(i%4096)*2
      const at=b[j],id=forward?b[j+1]&65535:b[j+1]>>>16
      p.matrix[Math.floor(at/p.w)][at%p.w]=id===65535?null:id
    }
  }
}
function trimHistory(stack){
  let bytes=0
  for(let i=stack.length-1;i>=0;i--){
    const action=stack[i]
    if(action.before){
      const {w,h}=action.before.p
      bytes+=w*h*(action.before.autoGrid?16:8)
    }else bytes+=action.blocks?action.blocks.length*32768:action.length*96
    if(bytes>64*1024**2||stack.length-i>80){stack.splice(0,Math.min(i+1,stack.length-1));break}
  }
}

export async function createDesk({html,colors,fingerprint,publicSite=false,studio,watermark='/brand.png'},call,stage){
  const desk=document.createElement('dialog')
  desk.id='maker';desk.setAttribute('aria-labelledby','mk-title')
  // The template is our fixed local resource. Never insert photo names or draft content as markup.
  desk.innerHTML=html
  document.body.append(desk)
  const $=id=>desk.querySelector('#mk-'+id)
  const board=$('board'),origin=$('origin'),review=$('review'),swap=$('swap')
  if(publicSite){
    $('back').textContent='图纸馆'
    desk.querySelector('.mk-private').textContent='拼豆神 · 免费制图'
    $('receipt').querySelector('p').textContent='导出自带夜跃水印。含作品文字请只用正向。照片与草稿留在你的设备上。'
  }
  const limits={mural:!!studio&&publicSite}
  const maxSide=limits.mural?1040:208
  const validSide=n=>Number.isInteger(n)&&n>=1&&n<=maxSide
  const large=()=>limits.mural&&p&&Math.max(p.w,p.h)>208
  if(limits.mural){
    for(const key of ['cols','rows','w','h'])$(key).max=maxSide
    for(const [key,box] of [['square',$('start').querySelector('.mk-seg')],['size',desk.querySelector('.mk-presets')]]){
      for(const n of [312,416,520,780,maxSide]){
        const b=document.createElement('button')
        b.type='button';b.dataset[key]=n;b.textContent=n;b.title=(n/52)+' 块 52 格底板'
        box.append(b)
      }
    }
    $('start').querySelector('p').textContent='每边 1–1040 格。超过 208 格按 52 格底板分页，可逐块精修。'
  }
  const base=colors.filter(c=>c.membership==='CORE221')
  const palette=base.concat(colors.filter(c=>c.membership!=='CORE221'))
  const keys=new Map(palette.map((c,i)=>[c.code,i]))
  const inks=palette.map(c=>labelInk(c.previewHEX))
  const nameOf=id=>id===null?'空位':palette[id].code
  const edits=()=>large()?new Strokes():[]
  const replay=(p,op,forward)=>{
    miniature=null
    if(op instanceof Strokes)op.apply(p,forward)
    else replayArray(p,op,forward)
  }
  const currentRows=()=>p.matrix.map(row=>row.map(i=>i===null?null:nameOf(i)))
  const settings=['w','h','limit','clean','scale']
  if(studio){
    const control=document.createElement('label')
    control.className='tuneChoice'
    control.innerHTML='<span>转图方式</span><select id="mk-style" aria-label="转图方式"><option value="balanced">均衡</option><option value="fine">保留细线</option><option value="soft">柔和色阶</option><option value="pixel">像素取样</option></select>'
    $('parameters').querySelector('.mk-presets').after(control)
    $('style').onchange=()=>{syncLabels();requestBuild()}
    settings.push('style')
  }
  const profile=()=>$('style')?.value||'balanced'
  // Geometry revisions live in the view, never in the saved bead-grid record.
  let past=[],future=[],referenceWindow=null,traceWindow=null,autoGrid=null
  const traceCrop=()=>traceWindow??photoCrop(trace.width,trace.height,{aspect:p.w/p.h})
  function snapshot(){
    return {p,config:previous&&{...previous},referenceWindow,autoGrid,retouched,traceWindow,traceId:traceEpoch}
  }
  let traceEpoch=0
  function startHistory(){
    past=[];future=[];referenceWindow=null;traceWindow=null;autoGrid=null
  }
  function changed(before){
    past.push({before,after:snapshot()});future=[]
    trimHistory(past)
    dirty=true;summarize();queueDraw()
  }
  function recall(frame){
    const selected=p.selected
    p=frame.p;p.selected=selected;previous=frame.config&&{...frame.config}
    autoGrid=frame.autoGrid;referenceWindow=frame.referenceWindow
    traceWindow=traceEpoch===frame.traceId?frame.traceWindow:null
    if(previous)restore()
    else{$('w').value=p.w;$('h').value=p.h}
    dispatch(false);retouched=frame.retouched;syncDisplay()
  }
  const num=id=>Number($(id).value)
  let image=null,photoInput=null,p,used,mode='pen',highlight=null,dirty=false,retouched=false
  let trace=null,display='chart',example=false
  // Only a display convention. Whiteness is never a reason to remove a cell.
  let darkEmpty=limits.mural
  if(limits.mural){
    const info=document.createElement('div')
    info.id='mk-spaceInfo'
    info.innerHTML='<small id="mk-emptyCount"></small><button type="button" id="mk-checker" title="只改空格的显示底色，不改变白色豆子与导出结果" aria-pressed="true">深色格底</button>'
    origin.after(info)
    $('checker').onclick=()=>{
      darkEmpty=!darkEmpty;miniature=null
      $('checker').setAttribute('aria-pressed',String(darkEmpty))
      queueDraw()
    }
    $('views').insertAdjacentHTML('beforeend','<button type="button" id="mk-split" title="左边原图，右边图纸。拖动滑条看细节">对比</button>')
    $('views').insertAdjacentHTML('afterend','<input type="range" id="mk-wipe" min="0" max="100" value="50" aria-label="原图与图纸分界位置" hidden>')
    $('split').onclick=()=>switchView('split')
    $('wipe').oninput=()=>queueDraw()
  }
  function detach(){
    traceEpoch++;traceWindow=null;trace?.close();trace=null;display='chart'
  }
  function syncDisplay(){
    if(!image&&!trace)display='chart'
    for(const id of ['original','mix','chart'])$(id).setAttribute('aria-pressed',String(id===display))
    $('views').hidden=!image&&!trace
    $('trace').hidden=!!(image||trace)
    $('detach').hidden=!trace
    $('blend').hidden=display!=='mix'
    if(limits.mural){
      $('wipe').hidden=display!=='split'
      $('split').setAttribute('aria-pressed',String(display==='split'))
    }
    $('state').textContent=display==='split'?'左原图 · 右图纸':!image&&!trace?'照着照片画，不改已有色号':display==='original'?'仅查看 · 可缩放平移':display==='mix'?'底图不会印出':
      (trace?'手动描画':retouched?'已手动修改':example?'双鲤示例 · 自动配色':'已自动配色')
    board.dataset.view=display
    $('over').checked=display!=='original'
  }
  function switchView(next){
    if(!trace&&!image&&next!=='chart')return
    display=next
    if(next==='mix')$('under').checked=true
    position=null;highlight=null
    syncLabels();queueDraw()
  }
  for(const key of ['original','mix','chart'])$(key).onclick=()=>switchView(key)
  let framing={x:.5,y:.5},previous,sourceDrag,zoom=1,panX=0,panY=0,tipTimer,frame,timer
  let hand=null,space=false,position=null,attempt=0,waiting=false,closed=false
  let lastActive=Date.now(),active=true
  const inform=text=>{
    clearTimeout(tipTimer);$('tip').textContent=text
    tipTimer=setTimeout(()=>$('tip').textContent='',4500)
  }
  function guarded(fn){
    return async e=>{
      try{await fn(e)}catch(err){inform(err instanceof TypeError?'操作未完成，请保存草稿后重试':err.message)}
    }
  }
  const isShape=k=>['line','rect','ellipse'].includes(k)
  function setTool(next){
    mode=next
    $('solid-opt').hidden=!['rect','ellipse'].includes(next)
    $('remove').setAttribute('aria-pressed',String(next==='remove'))
    $('remove').textContent=next==='remove'?'结束删色':'一键删色'
    board.classList.toggle('delete',next==='remove')
    for(const b of desk.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===mode))
    board.classList.toggle('move',next==='move')
  }
  function syncLabels(){
    syncDisplay()
    $('limit').disabled=!$('use-limit').checked;$('clean').disabled=!$('use-clean').checked||profile()==='pixel'
    $('use-clean').disabled=profile()==='pixel'
    $('reference').disabled=!$('under').checked;$('alpha').disabled=!$('over').checked
    for(const id of ['limit','clean','scale','alpha','reference']){
      $(id).nextElementSibling.textContent=$(id).disabled?(id==='limit'?'不限':'关闭'):$(id).value+(id==='limit'?' 色':'%')
    }
    for(const b of desk.querySelectorAll('[data-size]'))b.setAttribute('aria-pressed',String(+b.dataset.size===Math.max(num('w'),num('h'))))
  }
  function remember(){
    previous={use:[$('use-limit').checked,$('use-clean').checked],values:settings.map(id=>$(id).value),lock:$('lock').checked,framing:{...framing}}
  }
  function restore(){
    if(!previous)return
    settings.forEach((id,i)=>$(id).value=previous.values[i])
    $('use-limit').checked=previous.use[0];$('use-clean').checked=previous.use[1]
    $('lock').checked=previous.lock;framing={...previous.framing}
    syncLabels();drawReference()
  }
  function crop(){
    const win=referenceWindow||{x:0,y:0,width:image.width,height:image.height}
    if(referenceWindow&&num('scale')===100&&num('w')===p?.w&&num('h')===p?.h&&
       Math.abs(win.width/win.height-num('w')/num('h'))<1e-8)return {...win}
    // A cut along bead edges can land on fractional source pixels. Crop in unit space.
    const a=photoCrop(1,1,{aspect:num('w')/num('h')*win.height/win.width,zoom:num('scale')/100,panX:framing.x,panY:framing.y})
    return {width:a.width*win.width,height:a.height*win.height,x:a.x*win.width+win.x,y:a.y*win.height+win.y}
  }
  function longest(n){
    const dims=$('lock').checked?photoGrid(referenceWindow||image,n,limits):{w:n,h:n}
    $('w').value=dims.w;$('h').value=dims.h
  }
  function normalizedReference(){
    const k=Math.min(origin.clientWidth/image.width,origin.clientHeight/image.height)
    return {k,x:(origin.clientWidth-image.width*k)/2,y:(origin.clientHeight-image.height*k)/2}
  }
  function surface(canvas){
    const dpr=Math.min(2,window.devicePixelRatio||1)
    const w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr)
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
    const ctx=canvas.getContext('2d')
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,canvas.clientWidth,canvas.clientHeight)
    return ctx
  }
  function drawReference(){
    if(!image||!origin.clientWidth)return
    const c=surface(origin),{k,x,y}=normalizedReference()
    c.drawImage(image,x,y,image.width*k,image.height*k)
    if(!validSide(num('w'))||!validSide(num('h')))return
    const a=crop(),l=x+a.x*k,t=y+a.y*k,w=a.width*k,h=a.height*k
    c.fillStyle='#081a1dc2';c.beginPath();c.rect(0,0,origin.clientWidth,origin.clientHeight)
    c.rect(l,t,w,h);c.fill('evenodd')
    c.strokeStyle='#f9dd9f';c.lineWidth=1.5;c.strokeRect(l,t,w,h)
  }
  function sample(w,h,a){
    const unit=document.createElement('canvas')
    unit.width=w;unit.height=h
    const c=unit.getContext('2d',{willReadFrequently:true})
    c.imageSmoothingQuality='high'
    c.imageSmoothingEnabled=profile()!=='pixel'
    c.drawImage(image,a.x,a.y,a.width,a.height,0,0,w,h)
    return c.getImageData(0,0,w,h)
  }
  let conversion=null
  function wallCandidate(w,h,area){
    finish()
    const k=198/Math.max(w,h),source=sample(w,h,area)
    const thumbnail=sample(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)),area)
    const budget=$('use-limit').checked?num('limit'):base.length,speckles=$('use-clean').checked?num('clean')/100:0
    const box=document.createElement('dialog')
    box.className='wallBusy'
    box.innerHTML='<strong>正在为整墙配色</strong><p></p><progress></progress><button>取消，保留原画稿</button>'
    const progress=box.querySelector('progress')
    box.querySelector('p').textContent=w+' × '+h+' 格 · 照片留在本机'
    const worker=new Worker(new URL('./wall-worker.js',import.meta.url),{type:'module'})
    conversion=box
    function stop(error){
      if(conversion!==box)return
      conversion=null
      worker.terminate();box.close();box.remove()
      if(error){restore();inform(error)}
    }
    box.querySelector('button').onclick=()=>stop('已取消配色，原画稿未动')
    box.onclose=()=>stop('已取消配色，原画稿未动')
    worker.onerror=e=>{e.preventDefault();stop('配色组件无法打开，请刷新网页重试。原画稿未动')}
    worker.onmessage=({data})=>{
      if(!box.open||!desk.open||conversion!==box)return
      if(data.error)return stop(data.error)
      if(!data.ids){progress.max=data.total;progress.value=data.done;return}
      try{
        const project=fresh(w,h,limits)
        project.photoCandidate={state:'unreviewed',source:'photo',crop:area,budget,speckles}
        project.selected=data.first
        for(let y=0,at=0;y<h;y++)for(let x=0;x<w;x++){
          const key=data.ids[at++];project.matrix[y][x]=key?key-1:null
        }
        stop();acceptCandidate(w,h,area,{project});dirty=true
      }catch(e){stop(e.message);inform(e.message)}
    }
    try{
      desk.append(box);box.showModal()
      worker.postMessage({source,thumbnail,palette:base,budget,speckles,mode:profile()},[source.data.buffer,thumbnail.data.buffer])
    }catch(e){stop(e.message);return false}
    return true
  }
  function rebuild(){
    const w=num('w'),h=num('h')
    if(!validSide(w)||!validSide(h))throw Error('宽高须为 1 至 '+maxSide+' 的整数')
    const area=crop()
    if(limits.mural&&Math.max(w,h)>208)return wallCandidate(w,h,area)
    const candidate=photoCandidate(sample(w,h,area),base,{budget:$('use-limit').checked?num('limit'):base.length,speckles:$('use-clean').checked?num('clean')/100:0,
      detailSamples:profile()==='pixel'?null:sample(w*3,h*3,area),crop:area,paletteLabel:'PDS-1.0',mode:profile(),...photoStyle(profile())})
    acceptCandidate(w,h,area,candidate)
  }
  function acceptCandidate(w,h,area,candidate,from){
    const brush=p?.selected
    const same=p&&p.w===w&&p.h===h
    const before=from||(studio&&p?snapshot():null)
    const next=candidate.project
    next.palette=palette
    if(brush!==undefined)next.selected=brush
    // Retain explicit hand changes (including erasures) over a new photo sampling.
    // Project through source coordinates, not the old row numbers.
    const raw=studio?next.matrix.map(row=>row.slice()):null
    let outside=0,merged=0
    if(before&&retouched&&autoGrid){
      const prev=p.photoCandidate.crop,seen=new Uint8Array(w*h)
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=Math.floor((area.x+(x+.5)*area.width/w-prev.x)*p.w/prev.width)
        const j=Math.floor((area.y+(y+.5)*area.height/h-prev.y)*p.h/prev.height)
        if(i>=0&&i<p.w&&j>=0&&j<p.h&&autoGrid[j][i]!==p.matrix[j][i])next.matrix[y][x]=p.matrix[j][i]
      }
      for(let j=0;j<p.h;j++)for(let i=0;i<p.w;i++){
        if(autoGrid[j][i]===p.matrix[j][i])continue
        const x=Math.floor((prev.x+(i+.5)*prev.width/p.w-area.x)*w/area.width)
        const y=Math.floor((prev.y+(j+.5)*prev.height/p.h-area.y)*h/area.height)
        if(x<0||x>=w||y<0||y>=h){outside++;continue}
        if(seen[y*w+x])merged++
        seen[y*w+x]=1;next.matrix[y][x]=p.matrix[j][i]
      }
    }
    p=next;autoGrid=raw
    dispatch(same);remember()
    if(before){
      retouched=before.retouched;syncDisplay();changed(before)
      if(outside||merged)inform('有 '+outside+' 格手改移出取景，'+merged+' 格因缩小合并。可撤销。')
      else if(retouched)inform('已保留取景内手改，可撤销')
    }
  }
  function dispatch(keepView){
    retouched=false;highlight=null;position=null
    if(!keepView)fit()
    $('clear').hidden=$('origin').hidden=$('parameters').hidden=!image
    $('reopened').hidden=!!image
    if(!image&&!trace)$('reopened').textContent='点「加底图」照着照片画，或点「照片转图」生成新图纸。'
    syncLabels();drawReference();summarize();queueDraw()
  }
  function flush(){
    if(conversion)return true
    if(!timer)return
    clearTimeout(timer);timer=0
    if(!desk.open){restore();return}
    try{if(rebuild())return true;dirty=true}
    catch(e){restore();inform(e.message)}
  }
  function requestBuild(){
    if(!image)return
    if(sourceDrag)return
    if(!studio&&retouched&&!timer&&!confirm('重新配色会替换手工修改，并清空本图的撤销记录。可以先取消并保存草稿。继续吗？')){
      restore();return
    }
    syncLabels();drawReference()
    clearTimeout(timer);timer=setTimeout(flush,110)
  }
  for(const id of ['w','h'])$(id).onchange=()=>{
    if(!validSide(num(id))){restore();inform('每边请输入 1 至 '+maxSide+' 的整数');return}
    if($('lock').checked){
      const src=referenceWindow||image
      const scale=id==='w'?src.height/src.width:src.width/src.height
      const other=Math.max(1,Math.round(num(id)*scale))
      if(other>maxSide){restore();inform('原比例的长边不能超过 '+maxSide+' 格');return}
      $(id==='w'?'h':'w').value=other
    }
    requestBuild()
  }
  $('lock').onchange=()=>{
    if($('lock').checked){longest(Math.max(num('w'),num('h')));requestBuild()}
    else if(previous)previous.lock=false
  }
  for(const b of desk.querySelectorAll('[data-size]'))b.onclick=()=>{longest(+b.dataset.size);requestBuild()}
  for(const id of ['limit','clean','scale'])$(id).oninput=requestBuild
  for(const id of ['use-limit','use-clean'])$(id).onchange=requestBuild
  $('reference').oninput=()=>switchView('mix')
  $('under').oninput=()=>switchView($('under').checked?'mix':'chart')
  origin.onpointerdown=e=>{
    if(!image||sourceDrag)return
    if(flush())return
    if(!studio&&retouched&&!confirm('重新取景会替换手工修改。可以先取消并保存草稿。继续吗？'))return
    sourceDrag={x:e.clientX,y:e.clientY,at:framing,area:crop(),k:normalizedReference().k}
    origin.setPointerCapture(e.pointerId)
  }
  origin.onpointermove=e=>{
    if(!sourceDrag)return
    const {x,y,at,area,k}=sourceDrag
    const offset=(d,n)=>n<.001?0:d/k/n
    framing={x:clamp(at.x+offset(e.clientX-x,(referenceWindow||image).width-area.width),0,1),y:clamp(at.y+offset(e.clientY-y,(referenceWindow||image).height-area.height),0,1)}
    drawReference()
  }
  origin.onlostpointercapture=()=>{
    const start=sourceDrag;sourceDrag=null
    if(!start||start.at.x===framing.x&&start.at.y===framing.y)return
    try{if(!rebuild())dirty=true}catch(e){restore();inform(e.message)}
  }
  async function loadPhoto(blob,title,demo=false,stillOpen){
    const seq=++attempt
    if(!blob||!['image/jpeg','image/png','image/webp'].includes(blob.type)||blob.size>20*1024*1024)throw Error('请选择 20 MiB 以内的 JPG、PNG 或 WebP 照片')
    const next=await createImageBitmap(blob).catch(()=>{throw Error('照片无法解码，请换一张')})
    if(seq!==attempt||closed||(stillOpen&&!stillOpen())){next.close();return}
    if(next.width*next.height>40000000){next.close();throw Error('照片超过 4000 万像素，请先缩小照片')}
    if(flush()){next.close();return}
    if(dirty&&!confirm('当前画布有未存的修改，确定换图吗？')){next.close();return}
    const old=image,oldP=p,oldWindow=referenceWindow,oldGrid=autoGrid
    referenceWindow=null
    image=next;framing={x:.5,y:.5};$('lock').checked=true
    $('use-limit').checked=$('use-clean').checked=$('over').checked=$('under').checked=true;$('reference').value=100
    if(studio)$('style').value='balanced'
    $('scale').value=100;$('limit').value=32;$('clean').value=35;longest(demo?104:75)
    p=null
    try{rebuild()}catch(e){next.close();image=old;p=oldP;referenceWindow=oldWindow;autoGrid=oldGrid;restore();throw e}
    past=[];future=[];summarize()
    old?.close();detach();example=demo;photoInput=studio&&!demo?blob:null
    $('alpha').value=50;$('name').value=title||'我的拼豆';dirty=!demo
    setTool('pen');syncLabels();queueDraw()
    if(!demo)inform(studio?'已生成初稿。用「比较转图」选尺寸和细节，有色号的图可改用识别。':'已自动生成初稿。点「叠着改」对照照片修细节。')
    if(studio&&$('photoToChart'))$('photoToChart').hidden=!photoInput
    return true
  }
  const demo=async()=>loadPhoto(await (await fetch(publicSite?'./sample.webp':'/sample.webp')).blob(),'双鲤',true)
  $('demo').onclick=guarded(demo)
  $('import').onclick=()=>$('file').click()
  $('file').onchange=guarded(()=>{
    const file=$('file').files[0];$('file').value=''
    if(file)return loadPhoto(file,file.name.replace(/\.[^.]+$/,'').slice(0,18))
  })
  $('trace').onclick=()=>$('trace-file').click()
  $('trace-file').onchange=guarded(async()=>{
    const file=$('trace-file').files[0];$('trace-file').value=''
    if(!file||image||trace)return
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('请选择 20 MiB 以内的图片')
    const seq=++attempt
    const next=await createImageBitmap(file).catch(()=>{throw Error('无法读取这张底图')})
    if(seq!==attempt||closed||image||trace){next.close();return}
    if(next.width*next.height>40000000){next.close();throw Error('照片超过 4000 万像素，请先缩小照片')}
    traceEpoch++;traceWindow=null;trace=next;$('alpha').value=50;$('reference').value=100
    $('reopened').textContent='底图按画布比例居中裁切，只供描画。草稿只保留色号，重开后可再加底图。'
    switchView('mix');panel('paint');inform('底图只作参考，不会自动配色。')
  })
  $('detach').onclick=()=>{
    detach();switchView('chart')
    $('reopened').textContent='点「加底图」照着照片画，或点「照片转图」生成新图纸。'
  }
  $('name').oninput=()=>{dirty=true}
  function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a')
    a.href=url;a.download=name;a.click()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }
  function title(){return $('name').value.trim()||'我的拼豆'}
  function payload(){return {name:title(),reference:fingerprint,rows:currentRows()}}
  $('save').onclick=()=>{
    if(flush())return
    finish()
    const draft={format:'pds-curator/1',...payload()}
    download(new Blob([JSON.stringify(draft)],{type:'application/json'}),title()+'_制图草稿.json')
    dirty=false;inform('已请求下载草稿。请查看下载列表，草稿只含图纸，不含原照片')
  }
  $('open').onclick=()=>$('draft').click()
  $('draft').onchange=guarded(async()=>{
    const file=$('draft').files[0];$('draft').value=''
    if(!file)return
    if(file.size>(limits.mural?10*1024*1024:512*1024))throw Error('请选择本制图室保存的草稿')
    const seq=++attempt,data=await file.text().then(t=>JSON.parse(t)).catch(()=>null)
    if(seq!==attempt||closed)return
    openProject(data)
  })
  function openProject(data,original){
    const rows=data?.rows
    if(data?.format!=='pds-curator/1'||data.reference!==fingerprint||typeof data.name!=='string'||data.name.length>18||
      !Array.isArray(rows)||!validSide(rows.length)||!validSide(rows[0]?.length))throw Error('草稿版本、尺寸或参考色表不匹配，原图未动')
    const next=fresh(rows[0].length,rows.length,limits)
    next.palette=palette
    next.matrix=rows.map(r=>{
      if(!Array.isArray(r)||r.length!==next.w||r.some(c=>c!==null&&!keys.has(c)))throw Error('草稿有未知色号或行列不齐，原图未动')
      return r.map(c=>c===null?null:keys.get(c))
    })
    validate(next,limits);if(flush())return
    if(dirty&&!confirm('确定放下当前未保存的修改，打开这份草稿吗？'))return
    ++attempt
    image?.close();image=null;photoInput=null;detach();startHistory();p=next;previous=null;dirty=false
    $('over').checked=true;$('w').value=p.w;$('h').value=p.h;panel('paint')
    $('name').value=data.name;$('alpha').value=50;setTool('pen');dispatch(false)
    if(original){
      trace=original.bitmap;traceWindow=original.area;traceEpoch++
      $('reference').value=100;dirty=true
      $('reopened').textContent='原色号图保留为底图，草稿只保存核对后的格子。'
      switchView('chart');inform('已载入核对结果，可以查看原图或继续精修。请保存草稿。')
    }else inform('已打开草稿。可继续修改色号和空位')
    return true
  }
  function view(){
    const w=board.clientWidth,h=board.clientHeight
    const pad=$('axis').checked?32:10
    const fit=Math.min((w-pad*2)/p.w,(h-pad*2)/p.h)
    const step=Math.min(90,Math.max(.1,fit*zoom))
    const xLimit=Math.max(0,(p.w*step-w)/2+pad),yLimit=Math.max(0,(p.h*step-h)/2+pad)
    panX=clamp(panX,-xLimit,xLimit);panY=clamp(panY,-yLimit,yLimit)
    return {w,h,step,fit,x:(w-step*p.w)/2+panX,y:(h-step*p.h)/2+panY}
  }
  function fit(){zoom=1;panX=panY=0;queueDraw()}
  function scale(factor,point){
    const v=view()
    const r=board.getBoundingClientRect()
    const mx=point?point.clientX-r.left:v.w/2,my=point?point.clientY-r.top:v.h/2
    zoom=clamp(zoom*factor,1,Math.max(1,90/v.fit))
    const k=Math.min(90,v.fit*zoom)/v.step
    panX=mx-v.w/2-(mx-v.w/2-panX)*k;panY=my-v.h/2-(my-v.h/2-panY)*k
    queueDraw()
  }
  function hit(e){
    const v=view(),r=board.getBoundingClientRect()
    const left=e.clientX-r.left,top=e.clientY-r.top
    if($('axis').checked&&(left<29||left>v.w-29||top<22||top>v.h-22))return null
    const x=Math.floor((e.clientX-r.left-v.x)/v.step),y=Math.floor((e.clientY-r.top-v.y)/v.step)
    return x>=0&&x<p.w&&y>=0&&y<p.h?{x,y}:null
  }
  // The live cursor lives on a separate, transparent surface. Moving over 208² cells
  // only redraws the lens, never the entire labelled grid.
  const lens=document.createElement('canvas')
  lens.className='mk-lens';lens.setAttribute('aria-hidden','true')
  board.after(lens)
  function inspectCell(){
    const c=surface(lens),{x,y,w,h,step:d}=view()
    $('cell').textContent=position?('第 '+(position.y+1)+' 行　'+(position.x+1)+' 列　'+nameOf(p.matrix[position.y][position.x])):
      (matchMedia('(max-width:880px), (pointer:coarse)').matches?'长按看说明 · 双指缩放':($('labels').checked&&d<17?'指向任意格，查看局部大字':'滚轮缩放 · Alt 取色 · 右键擦除'))
    if(!position||mode==='move'||display==='original'||display==='split')return
    const px=x+d*position.x,py=y+d*position.y
    c.lineWidth=3;c.strokeStyle='white';c.strokeRect(px,py,d,d)
    c.lineWidth=1.5;c.strokeStyle='#992f19';c.strokeRect(px,py,d,d)
    if(!$('labels').checked||d>=19||h<182)return
    const cell=32,left=px<w/2?w-180:20,top=py<h/2?h-180:20
    c.fillStyle='#10292b';c.fillRect(left-5,top-5,170,170)
    c.textAlign='center';c.textBaseline='middle';c.font='600 14px Arial'
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const id=p.matrix[position.y+j]?.[position.x+i]
      if(id===undefined)continue
      const l=left+(i+2)*cell,t=top+(j+2)*cell
      c.fillStyle=id===null?'#f9f7ef':palette[id].previewHEX
      c.fillRect(l,t,31,31)
      c.fillStyle=id===null?'#686560':inks[id]
      c.fillText(id===null?'空':nameOf(id),l+16,t+16,29)
    }
    c.strokeStyle='#fff';c.lineWidth=4;c.strokeRect(left+64,top+64,31,31)
    c.strokeStyle='#bc3418';c.lineWidth=2;c.strokeRect(left+64,top+64,31,31)
  }
  let redraw=false
  function queueDraw(base=true){
    if(base)redraw=true
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0
      if(!desk.open||!p||!board.clientWidth)return
      if(redraw){draw();redraw=false}
      inspectCell()
    })
  }
  let miniature=null
  const rgb=palette.map(q=>parseInt(q.previewHEX.slice(1),16))
  function smallView(){
    const mix=display==='mix'
    if(miniature&&miniature.mix===mix&&miniature.highlight===highlight)return miniature.canvas
    const canvas=document.createElement('canvas')
    canvas.width=p.w;canvas.height=p.h
    const context=canvas.getContext('2d'),image=context.createImageData(p.w,p.h)
    const a=image.data
    let offset=0
    for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){
      const id=p.matrix[y][x]
      const vacant=darkEmpty?((x+y)%2?0x566975:0x405663):((x+y)%2?0xf2f0e9:0xfffdf7)
      const col=highlight!==null&&highlight!==id?0xf4f2eb:id===null?vacant:rgb[id]
      a[offset++]=col>>>16;a[offset++]=(col>>8)&255;a[offset++]=col&255
      a[offset++]=mix&&id===null?0:255
    }
    context.putImageData(image,0,0)
    miniature={canvas,highlight,mix}
    return canvas
  }
  function draw(){
    const c=surface(board),{x,y,w,h,step:d}=view()
    const x0=Math.max(0,Math.floor(-x/d)),x1=Math.min(p.w,Math.ceil((w-x)/d))
    const y0=Math.max(0,Math.floor(-y/d)),y1=Math.min(p.h,Math.ceil((h-y)/d))
    const labels=$('labels').checked,axes=$('axis').checked
    const alpha=display==='original'?0:display==='mix'?num('alpha')/100:1
    $('rate').textContent=Math.round(zoom*100)+'%'
    c.save()
    if(axes){c.beginPath();c.rect(29,22,w-58,h-44);c.clip()}
    c.fillStyle='#fffdf7';c.fillRect(x,y,p.w*d,p.h*d)
    if(alpha<1&&(trace||image)){
      const a=trace?traceCrop():p.photoCandidate.crop
      c.globalAlpha=display==='original'?1:num('reference')/100
      c.drawImage(trace||image,a.x,a.y,a.width,a.height,x,y,p.w*d,p.h*d)
    }
    c.textBaseline='middle';c.textAlign='center'
    c.font='600 '+Math.min(32,Math.max(1,d*.49))+'px Arial'
    const unit=1/(Math.min(2,window.devicePixelRatio||1))
    // Round shared edges identically. (x+d*i)+d can land on the other side of half a pixel.
    const at=n=>Math.round(n/unit)*unit
    if(alpha&&large()&&(d<3||(x1-x0)*(y1-y0)>160000)){
      c.globalAlpha=alpha;c.imageSmoothingEnabled=d<1
      c.drawImage(smallView(),x,y,p.w*d,p.h*d)
    }else if(alpha)for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
      const id=p.matrix[j][i],l=x+d*i,t=y+d*j
      c.globalAlpha=id===null&&display==='mix'?0:alpha
      const vacant=darkEmpty?((i+j)%2?'#566975':'#405663'):((i+j)%2?'#f2f0e9':'#fffdf7')
      c.fillStyle=id===null?vacant:palette[id].previewHEX
      c.fillRect(at(l),at(t),at(x+d*(i+1))-at(l),at(y+d*(j+1))-at(t))
      if(labels&&id!==null){
        // Tiny labels remain part of the overview. The lens carries the high-contrast reading copy.
        c.globalAlpha=alpha*clamp((d-3)/9,.24,1)
        c.fillStyle=inks[id];c.fillText(nameOf(id),l+d/2,t+d/2+.4,d*.95)
      }
      if(highlight!==null){
        c.globalAlpha=1
        if(id!==highlight){c.fillStyle='#f4f2ebdc';c.fillRect(at(l),at(t),at(x+d*(i+1))-at(l),at(y+d*(j+1))-at(t))}
        else{c.strokeStyle=inks[id];c.lineWidth=1;c.strokeRect(l+.5,t+.5,d-1,d-1)}
      }
    }
    c.globalAlpha=1
    if(alpha&&d>=12){
      for(let i=x0;i<=x1;i++){
        c.fillStyle=i%26?'#182e3140':'#182e319c';c.fillRect(at(x+d*i),y,i%26?.75:1.5,d*p.h)
      }
      for(let i=y0;i<=y1;i++){
        c.fillStyle=i%26?'#182e3140':'#182e319c';c.fillRect(x,at(y+d*i),d*p.w,i%26?.75:1.5)
      }
    }
    if(display==='split'&&(trace||image)){
      const a=trace?traceCrop():p.photoCandidate.crop
      const l=Math.max(x,axes?29:0),r=Math.min(x+d*p.w,w-(axes?29:0))
      const edge=l+Math.max(0,r-l)*num('wipe')/100
      c.save();c.beginPath();c.rect(x,y,edge-x,p.h*d);c.clip()
      c.fillStyle='#fffdf7';c.fillRect(x,y,p.w*d,p.h*d)
      c.imageSmoothingEnabled=true
      c.drawImage(trace||image,a.x,a.y,a.width,a.height,x,y,p.w*d,p.h*d)
      c.restore()
      c.fillStyle='#18333d';c.fillRect(edge-2,y,4,p.h*d)
      c.fillStyle='#ffdfa7';c.fillRect(edge-1,y,2,p.h*d)
    }
    c.restore()
    if(axes){
      // restore() also restores the canvas text anchor. Centre all four rulers explicitly.
      c.font='12px Arial';c.textAlign='center';c.textBaseline='middle'
      const gap=large()?(d>=34?1:d>=7?5:d>=4?10:26*Math.ceil(34/(26*d))):d>=25?1:d>=6?5:d>=3?10:26
      const top=clamp(y-13,9,h-9),bottom=clamp(y+d*p.h+13,9,h-9)
      const left=clamp(x-16,15,w-15),right=clamp(x+d*p.w+16,15,w-15)
      const axis=(n,xx,yy)=>{
        if(xx<5||xx>w-5||yy<6||yy>h-6)return
        c.fillStyle='#eef0e8f2';c.fillRect(xx-16,yy-8,32,16)
        c.fillStyle='#203e40';c.fillText(n,xx,yy)
      }
      for(let i=x0;i<x1;i++)if(i===0||(i+1)%gap===0||i===p.w-1){
        const xx=x+(i+.5)*d
        if(xx<29||xx>w-29||i!==p.w-1&&gap>1&&p.w>1&&(p.w-1-i)*d<27)continue
        axis(i+1,xx,top);axis(i+1,xx,bottom)
      }
      for(let j=y0;j<y1;j++)if(j===0||(j+1)%gap===0||j===p.h-1){
        const yy=y+(j+.5)*d
        if(yy<22||yy>h-22||j!==p.h-1&&gap>1&&p.h>1&&(p.h-1-j)*d<18)continue
        axis(j+1,left,yy);axis(j+1,right,yy)
      }
    }
  }
  $('in').onclick=()=>scale(1.5)
  $('out').onclick=()=>scale(1/1.5)
  $('fit').onclick=fit
  $('axis').onchange=queueDraw
  $('labels').onchange=queueDraw
  $('alpha').oninput=()=>switchView('mix')
  board.onwheel=e=>{e.preventDefault();if(!hand)scale(e.deltaY>0?.85:1/.85,e)}
  board.oncontextmenu=e=>e.preventDefault()
  function put(x,y,id){
    const was=p.matrix[y][x]
    if(was===id)return
    hand.op.push([x+y*p.w,was,id])
    p.matrix[y][x]=id;miniature=null
  }
  function fill(x,y,id){
    const from=p.matrix[y][x]
    if(from===id)return
    // Mark at enqueue time. A cell can never occupy more than one queue slot.
    const todo=new Uint32Array(p.w*p.h)
    let tail=0
    function visit(a,b){
      if(a<0||a>=p.w||b<0||b>=p.h||p.matrix[b][a]!==from)return
      put(a,b,id);todo[tail++]=b*p.w+a
    }
    visit(x,y)
    for(let i=0;i<tail;i++){
      const a=todo[i]%p.w,b=Math.floor(todo[i]/p.w)
      visit(a-1,b);visit(a+1,b);visit(a,b-1);visit(a,b+1)
    }
  }
  function rememberEdits(op){
    if(!op.length)return
    const stack=studio?past:p.undo
    stack.push(op);if(studio)future=[];else p.redo=[]
    if(studio)trimHistory(stack)
    else if(stack.length>80)stack.shift()
    dirty=retouched=true;summarize();queueDraw()
  }
  function finish(){
    if(!hand)return
    const {op}=hand;hand=null;rememberEdits(op)
  }
  function undo(forward){
    if(flush())return
    finish()
    const back=studio?past:p.undo,ahead=studio?future:p.redo
    const op=(forward?ahead:back).pop()
    if(!op)return
    ;(forward?back:ahead).push(op)
    if(op.before){
      recall(forward?op.after:op.before)
      dirty=true;inform((forward?'已重做':'已撤销')+' · '+p.w+' × '+p.h+' 格');return
    }
    replay(p,op,forward)
    dirty=retouched=true;summarize();queueDraw()
  }
  $('undo').onclick=()=>undo(false)
  $('redo').onclick=()=>undo(true)
  const narrow=matchMedia('(max-width:535px)')
  function pinHistory(){
    if(studio)return
    for(const [id,label] of [['undo','撤销'],['redo','重做']]){
      const b=$(id)
      b.setAttribute('aria-label',label)
      if(narrow.matches)$('import').before(b)
      else desk.querySelector('.mk-tools').append(b)
    }
  }
  narrow.addEventListener('change',pinHistory)
  pinHistory()
  function stamp(x,y,id){
    const n=num('width'),k=Math.floor(n/2)
    for(let i=x-k;i<x-k+n;i++)for(let j=y-k;j<y-k+n;j++){
      if(i>=0&&j>=0&&i<p.w&&j<p.h)put(i,j,id)
    }
  }
  function shape(to){
    replay(p,hand.op,false);hand.op=edits()
    const {start:a,tool,id}=hand
    const dot=(x,y)=>stamp(x,y,id)
    if(tool==='line')return stroke(a.x,a.y,to.x,to.y,dot)
    const l=Math.min(a.x,to.x),r=Math.max(a.x,to.x),t=Math.min(a.y,to.y),b=Math.max(a.y,to.y)
    const solid=$('solid').checked
    if(tool==='rect'||l===r||t===b){
      for(let y=t;y<=b;y++){
        if(solid){for(let x=l;x<=r;x++)put(x,y,id)}
        else if(y===t||y===b)stroke(l,y,r,y,dot)
        else{dot(l,y);dot(r,y)}
      }
      return
    }
    // Sample both axes so that narrow ellipses have no gaps at the four extrema.
    const cx=(l+r)/2,cy=(t+b)/2,rx=(r-l)/2,ry=(b-t)/2
    const edge=u=>Math.sqrt(Math.max(0,1-u*u))
    for(let y=t;y<=b;y++){
      const lo=Math.round(cx-rx*edge((y-cy)/ry)),hi=l+r-lo
      if(solid){for(let x=lo;x<=hi;x++)put(x,y,id)}
      else{dot(lo,y);dot(hi,y)}
    }
    for(let x=l;x<=r;x++){
      const top=Math.round(cy-ry*edge((x-cx)/rx))
      if(solid){put(x,top,id);put(x,b+t-top,id)}
      else{dot(x,top);dot(x,b+t-top)}
    }
  }
  function discardStroke(){
    if(hand?.op.length)replay(p,hand.op,false)
    hand=null;queueDraw()
  }
  function eraseCode(id){
    if(id===null)return inform('这里已经是空位')
    const op=edits()
    p.matrix.forEach((row,y)=>row.forEach((v,x)=>{if(v===id)op.push([y*p.w+x,id,null])}))
    replay(p,op,true);rememberEdits(op)
    inform('已删除 '+op.length+' 格 '+nameOf(id)+' · 可整组撤销')
  }
  const touches=new Map()
  let pinch=null,lastMiddle=null
  function gesture(){
    const [a,b]=[...touches.values()]
    return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.max(2,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))}
  }
  function touchMove(e){
    if(e.pointerType!=='touch'||!touches.has(e.pointerId))return false
    touches.set(e.pointerId,e)
    if(!pinch)return false
    if(touches.size===2){
      const next=gesture()
      scale(next.d/pinch.d,{clientX:pinch.x,clientY:pinch.y})
      panX+=next.x-pinch.x;panY+=next.y-pinch.y;pinch=next
    }
    return true
  }
  function endTouch(e){
    if(touches.delete(e.pointerId)&&!touches.size)pinch=null
  }
  board.onpointercancel=e=>{endTouch(e);if(hand?.pointer===e.pointerId)discardStroke()}
  board.onpointerup=e=>{
    if(hand?.pointer===e.pointerId&&isShape(hand.tool))shape(hit(e)||hand.start)
    if(hand?.pointer===e.pointerId&&hand.tool==='remove'&&hand.tap!==undefined)eraseCode(hand.tap)
    endTouch(e)
  }
  board.onpointerdown=e=>{
    if(!p)return
    if(e.pointerType==='touch'){
      board.setPointerCapture(e.pointerId);touches.set(e.pointerId,e)
      if(touches.size===2){discardStroke();pinch=gesture();position=null;return}
      if(touches.size>2||pinch)return
    }
    if(hand)return
    e.preventDefault();if(flush())return
    board.focus({preventScroll:true})
    if(e.button===1){
      if(lastMiddle&&e.timeStamp-lastMiddle.time<420&&Math.hypot(lastMiddle.x-e.clientX,lastMiddle.y-e.clientY)<8){lastMiddle=null;fit();return}
      lastMiddle={time:e.timeStamp,x:e.clientX,y:e.clientY}
    }
    const tool=display==='original'||display==='split'||e.button===1?'move':e.button===2?'eraser':e.altKey?'pick':space?'fill':mode
    const cell=hit(e)
    if(!cell&&tool!=='move')return
    position=cell
    if(tool==='pick'){
      const id=p.matrix[cell.y][cell.x]
      if(id===null)inform('这里是空位')
      else{select(id);inform('已取色 '+nameOf(id))}
      queueDraw();return
    }

    board.setPointerCapture(e.pointerId)
    const id=tool==='eraser'?null:p.selected
    hand={pointer:e.pointerId,start:cell,x:e.clientX,y:e.clientY,panX,panY,op:edits(),id,tool}
    if(tool==='fill')fill(cell.x,cell.y,id)
    else if(tool==='remove')hand.tap=p.matrix[cell.y][cell.x]
    else if(tool!=='move')stamp(cell.x,cell.y,id)
    queueDraw()
  }
  board.onpointermove=e=>{
    if(!p||touchMove(e)||hand&&hand.pointer!==e.pointerId)return
    position=hit(e)
    if(hand?.tool==='move'){
      panX=hand.panX+e.clientX-hand.x;panY=hand.panY+e.clientY-hand.y
    }else if(hand&&isShape(hand.tool)){
      if(position)shape(position)
    }else if(hand&&['pen','eraser'].includes(hand.tool)){
      if(position){
        const a=hand.start||position
        stroke(a.x,a.y,position.x,position.y,(x,y)=>stamp(x,y,hand.id))
      }
      hand.start=position
    }else if(hand?.tool==='remove'&&Math.hypot(hand.x-e.clientX,hand.y-e.clientY)>9)hand.tap=undefined
    queueDraw(!!hand)
  }
  board.onlostpointercapture=e=>{endTouch(e);if(hand?.pointer===e.pointerId)finish()}
  board.onpointerleave=()=>{if(!hand){position=null;queueDraw(false)}}
  for(const b of desk.querySelectorAll('[data-tool]'))b.onclick=()=>{
    if(display==='split'&&b.dataset.tool!=='move')switchView('chart')
    setTool(b.dataset.tool)
  }
  function keysDown(e){
    if(!desk.open||desk.querySelector('dialog[open]')||!p||e.target.matches('input,select,textarea'))return
    if(e.key==='Escape'&&hand){discardStroke();e.preventDefault();return}
    if(e.code==='Space'){e.preventDefault();space=true}
    if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
      e.preventDefault();undo(e.code==='KeyY'||e.shiftKey)
    }
  }
  document.addEventListener('keydown',keysDown)
  window.addEventListener('keyup',e=>{if(e.code==='Space')space=false})
  window.addEventListener('blur',()=>{space=false;finish()})
  let library='used',series=''
  const families={A:'黄橙',B:'绿色',C:'蓝青',D:'蓝紫',E:'粉色',F:'红色',G:'棕色',H:'黑白灰',M:'低饱和',P:'珠光',R:'果冻',Q:'温变',T:'透明亮片',Y:'夜光',ZG:'光变',L:'高透'}
  const family=c=>c.code.match(/^[A-Z]+/)[0]
  const info=palette.map(c=>{
    const [r,g,b]=c.previewHEX.slice(1).match(/../g).map(x=>parseInt(x,16))
    const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min
    const hue=d<14?380:((max===r?(g-b)/d:max===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360
    const group=family(c),name=families[group]
    const tone=hue===380?'黑白灰':hue<16||hue>340?'红':hue<42?'橙棕':hue<68?'黄':hue<158?'绿':hue<195?'青':hue<253?'蓝':hue<294?'紫':'粉'
    return {hue,tone,group,name,light:max+min}
  })
  const hueOrder=(a,b)=>Math.floor(info[a].hue/12)-Math.floor(info[b].hue/12)||info[b].light-info[a].light||a-b
  function select(id){
    p.selected=id
    if(!isShape(mode))setTool('pen')
    displayBrush()
    for(const b of desk.querySelectorAll('button[data-index]'))b.setAttribute('aria-pressed',String(+b.dataset.index===id))
  }
  function displayBrush(){
    const c=palette[p.selected],m=info[p.selected]
    $('selected').textContent=c.code;$('swatch').style.backgroundColor=c.previewHEX
    $('chip').textContent=(c.membership==='CORE221'?m.name:'◇ '+m.name)+' '+c.previewHEX
    $('chip').title=c.previewHEX+' 屏幕参考'
    $('ink').textContent=c.code;$('ink').style.background=c.previewHEX;$('ink').style.color=inks[p.selected]
  }
  function estimates(){
    const n=used.reduce((s,pair)=>s+pair[1],0),rate=num('speed')
    $('hours').textContent=rate>0&&rate<=5000?'约 '+Math.ceil(n*60/rate)+' 分钟 · 按你的速度估算':'请输入每小时 1 到 5000 颗'
  }
  $('speed').oninput=estimates
  function chip(id,count,mini=false){
    const c=palette[id],b=document.createElement('button'),i=document.createElement('i')
    b.dataset.index=id;b.setAttribute('aria-pressed',String(id===p.selected))
    i.style.backgroundColor=c.previewHEX;i.style.color=inks[id]
    i.textContent=c.code+(c.membership==='CORE221'?'':' ◇')
    b.title=c.code+' · '+info[id].name+' · '+c.previewHEX+(c.membership==='CORE221'?'':' · 请核对材质')
    b.append(i,count+(mini?'':' 颗'))
    b.onclick=()=>{
      if(mode==='remove'&&count){eraseCode(id);return}
      select(id)
      if(!mini&&desk.dataset.panel==='colors')panel('paint')
    }
    b.onpointerenter=e=>{if(e.pointerType==='mouse'&&count&&!hand){highlight=id;queueDraw()}}
    b.onpointerleave=()=>{highlight=null;queueDraw()}
    b.oncontextmenu=e=>{e.preventDefault();if(count)batch(id);else inform('这种色号还没用在图里')}
    return b
  }
  function summarize(){
    miniature=null
    if($('wall'))$('wall').hidden=!large()
    syncDisplay()
    used=[...stats(p)].filter(([id])=>id!==null).sort((a,b)=>b[1]-a[1]||a[0]-b[0])
    const beads=used.reduce((n,entry)=>n+entry[1],0)
    $('total').textContent=p.w+' × '+p.h+'　'+beads+' 颗　'+used.length+' 色'+(p.w*p.h===beads?'':'　'+(p.w*p.h-beads)+' 空')
    if(limits.mural){
      const empty=p.w*p.h-beads
      $('emptyCount').textContent=empty?'格底不拼 · '+empty+' 空位':'满底 · 白色也算豆'
      $('checker').hidden=!empty
      if($('sendBoard'))$('sendBoard').disabled=!beads
    }
    $('undo').disabled=!(studio?past:p.undo).length;$('redo').disabled=!(studio?future:p.redo).length
    $('batch').disabled=!used.length
    $('proof').disabled=!used.length&&!large()
    $('remove').disabled=!used.length
    if(!used.length&&mode==='remove')setTool('pen')
    const x=$('strip').scrollLeft
    $('strip').replaceChildren(...used.map(([id,n])=>chip(id,n,true)))
    if(!used.length)$('strip').textContent='点选色卡后，在空格上落笔'
    $('strip').scrollLeft=x
    displayBrush();estimates();swatches()
  }
  $('strip').onwheel=e=>{if(e.deltaY&&$('strip').scrollWidth>$('strip').clientWidth){e.preventDefault();$('strip').scrollLeft+=e.deltaY}}
  function swatches(){
    const list=$('list'),where=list.scrollTop,frag=document.createDocumentFragment()
    const counts=new Map(used),needle=$('find').value.trim().toUpperCase()
    const hue=$('sort').value==='hue'
    for(const id of ['all','used','base','special'])$(id).setAttribute('aria-pressed',String(library===id))
    highlight=null;queueDraw()
    let subset=library==='used'?[...counts.keys()]:[...palette.keys()].filter(i=>library==='all'||(i<base.length)===(library==='base'))
    const groups=$('groups')
    groups.replaceChildren()
    if(['base','special'].includes(library)){
      for(const k of ['',...new Set(subset.map(i=>info[i].group))]){
        const b=document.createElement('button')
        b.textContent=k?k+' '+families[k]:'全系'
        b.setAttribute('aria-pressed',String(k===series))
        b.onclick=()=>{series=k;$('find').value='';swatches();list.scrollTop=0}
        groups.append(b)
      }
    }
    if(series)subset=subset.filter(i=>info[i].group===series)
    if(needle){
      const match=id=>{
        const c=palette[id],m=info[id]
        return c.code.includes(needle)||c.previewHEX.includes(needle)&&needle.startsWith('#')||
          (m.name+m.tone).includes(needle.replace(/色$/,''))||m.group==='ZG'&&c.code.replace('ZG','Z')===needle
      }
      subset=subset.filter(match)
      if(!subset.length&&library!=='all'){
        subset=[...palette.keys()].filter(match)
        if(subset.length){
          const h=document.createElement('p');h.textContent='当前分类无匹配，以下来自全部色卡';frag.append(h)
        }
      }
    }
    if(hue)subset.sort(hueOrder)
    if(needle)subset.sort((a,b)=>Number(nameOf(b)===needle)-Number(nameOf(a)===needle))
    let last
    for(const id of subset){
      const m=info[id],group=hue?m.tone:m.group+' · '+m.name
      if((library!=='used'||hue)&&group!==last&&!needle){
        const head=document.createElement('strong');head.textContent=group;frag.append(head);last=group
      }
      frag.append(chip(id,counts.get(id)||0))
    }
    if(!frag.childElementCount){
      const hint=document.createElement('p');hint.textContent=needle?'没有匹配的色号。试试 A10 或珠光。':'请到「基础 221」或「特殊 92」中选色。'
      frag.append(hint)
    }
    list.replaceChildren(frag);list.scrollTop=where
  }
  for(const k of ['all','used','base','special'])$(k).onclick=()=>{
    library=k;series='';$('find').value='';swatches();$('list').scrollTop=0
  }
  $('find').oninput=$('sort').onchange=()=>{swatches();$('list').scrollTop=0}
  function batch(id){
    if(flush()||!used.length)return
    const from=$('from'),to=$('to')
    from.replaceChildren(...used.map(([key,n])=>new Option(nameOf(key)+' · '+n+' 颗',key)))
    if(used.some(([key])=>key===id))from.value=id
    to.replaceChildren(new Option('删除，留为空位','blank'),...palette.map((c,i)=>new Option(c.code+'  '+c.previewHEX+(i>=base.length?' ◇ 特殊材质':''),i)))
    to.value=+from.value===p.selected?'blank':p.selected
    function delta(){
      const a=+from.value,b=to.value==='blank'?null:+to.value,n=new Map(used).get(a)
      highlight=a;queueDraw()
      $('affected').textContent=a===b?'请选择不同的色号。':'把 '+n+' 格 '+nameOf(a)+' 全部改为'+nameOf(b)+'，可整组撤销。'+(b>=base.length?'需核对实物材质。':'')
      $('apply').disabled=a===b
    }
    from.onchange=to.onchange=delta
    delta();swap.showModal()
  }
  $('batch').onclick=()=>batch(used.some(([i])=>i===p.selected)?p.selected:used[0]?.[0])
  $('cancel').onclick=()=>swap.close()
  swap.onclose=()=>{highlight=null;queueDraw()}
  $('apply').onclick=()=>{
    const a=+$('from').value,b=$('to').value==='blank'?null:+$('to').value
    const op=edits()
    p.matrix.forEach((row,y)=>row.forEach((v,x)=>{if(v===a)op.push([y*p.w+x,a,b])}))
    replay(p,op,true);rememberEdits(op);swap.close();inform('改了 '+op.length+' 格，可点撤销还原')
  }

  function panel(next){
    desk.dataset.panel=next
    if(next==='colors'&&library==='used'&&!used.length)$('base').click()
    if(next==='photo')requestAnimationFrame(drawReference)
  }
  $('adjust').onclick=()=>panel('photo')
  $('ink').onclick=()=>{
    desk.classList.remove('quiet');$('collapse').setAttribute('aria-pressed','false');$('collapse').textContent='收色盘'
    if(matchMedia('(max-width:880px),(max-height:520px)').matches)panel('colors')
    else $('find').focus()
    if(library==='used'&&!used.length)$('base').click()
  }
  for(const area of ['.mk-in','.mk-side']){
    const b=document.createElement('button')
    b.className='mk-mobile mk-dismiss';b.textContent='回到画布 ›';b.onclick=()=>panel('paint')
    desk.querySelector(area).prepend(b)
  }
  panel('paint')
  $('collapse').onclick=e=>{
    const off=desk.classList.toggle('quiet')
    e.currentTarget.setAttribute('aria-pressed',String(off));e.currentTarget.textContent=off?'展色盘':'收色盘'
  }
  $('theme').onclick=e=>{const dark=desk.classList.toggle('night');e.currentTarget.textContent=dark?'日间':'夜间';e.currentTarget.setAttribute('aria-pressed',String(dark))}
  $('help').onclick=()=>$('guide').showModal()
  $('got').onclick=()=>$('guide').close()
  $('remove').onclick=()=>{
    setTool(mode==='remove'?'pen':'remove')
    if(mode==='remove')inform('点击图中或下方色条中的颜色，删除整种色号')
  }
  for(const b of desk.querySelectorAll('[data-square]'))b.onclick=()=>{$('rows').value=$('cols').value=b.dataset.square}
  $('new').onclick=()=>{if(flush())return;finish();$('start').showModal()}
  $('abort').onclick=()=>$('start').close()
  function blank(w,h){
    if(flush())return
    finish()
    if(dirty&&!confirm('当前图纸有未保存的修改，确定放下它并打开空白画布吗？'))return
    ++attempt
    const selected=p?.selected??0
    image?.close();image=null;photoInput=null;detach();startHistory();p=fresh(w,h,limits);p.palette=palette;p.selected=selected
    $('w').value=w;$('h').value=h;$('name').value='我的拼豆';$('alpha').value=50;$('over').checked=true
    previous=null;dirty=false;setTool('pen');dispatch(false);$('start').close()
    $('base').click();panel('paint')
  }
  $('create').onsubmit=e=>{e.preventDefault();if(validSide(num('cols'))&&validSide(num('rows')))blank(num('cols'),num('rows'))}
  $('clear').onclick=()=>blank(p.w,p.h)
  desk.oncancel=e=>{
    if(e.target!==desk)return
    e.preventDefault()
    if(desk.dataset.panel!=='paint')panel('paint')
    else if(mode==='remove')setTool('pen')
    else if(studio)desk.close()
  }
  $('file').addEventListener('change',()=>panel('paint'))
  desk.ondragover=e=>e.preventDefault()
  desk.ondrop=guarded(async e=>{
    e.preventDefault()
    const file=e.dataTransfer.files[0]
    if(file&&!desk.querySelector('dialog[open]'))await loadPhoto(file,file.name.replace(/\.[^.]+$/,'').slice(0,18))
  })

  let front,back,side='正向',sheetURL
  function displaySheet(name){
    side=name
    if(sheetURL)URL.revokeObjectURL(sheetURL)
    const sheet=$('sheet')
    sheet.src=sheetURL=URL.createObjectURL(side==='正向'?front:back)
    sheet.hidden=false;sheet.classList.remove('big')
    $('direction').textContent=side==='正向'?'查看镜像':'查看正向'
    $('review-title').textContent=title()+' · '+side
    sheet.parentElement.scrollTo(0,0)
  }
  async function processProof(message,task){
    if(waiting)return
    waiting=true;$('progress').textContent=message
    $('return').disabled=true;$('receipt').inert=true
    try{await task()}
    catch(e){$('progress').textContent=e instanceof TypeError?'无法生成图纸，请保存草稿后重试。':e.message}
    finally{waiting=false;$('return').disabled=false;$('receipt').inert=false}
  }
  $('proof').onclick=()=>{
    if(flush()){delete desk.dataset.exportIntent;return}
    finish()
    if(large()){
      delete desk.dataset.exportIntent
      desk.dispatchEvent(new CustomEvent('wall-export'));return
    }
    $('receipt').hidden=$('sheet').hidden=$('stage').hidden=$('direction').hidden=$('neg').hidden=true
    $('verify').hidden=$('pair').hidden=$('proofread').checked=false;$('pair').disabled=true
    $('review-title').textContent='核对图纸'
    review.showModal()
    processProof('正在本设备上绘制正向总图…',async()=>{
      front=await call('/proof',payload())
      displaySheet('正向')
      $('receipt').hidden=false
      $('progress').textContent='点击总图放大核对。自动配色可能有偏差，图下方有实际用色和颗数。'
    })
  }
  $('sheet').onclick=e=>{
    const el=e.currentTarget,box=el.parentElement
    const x=e.offsetX/el.clientWidth,y=e.offsetY/el.clientHeight
    if(el.classList.toggle('big'))box.scrollTo(el.clientWidth*x-box.clientWidth/2,el.clientHeight*y-box.clientHeight/2)
  }
  $('direction').onclick=()=>displaySheet(side==='正向'?'镜像':'正向')
  $('proofread').onchange=()=>$('pair').disabled=!$('proofread').checked
  $('pair').onclick=()=>processProof('正在生成镜像，逐格比对色样、空位和字形…',async()=>{
    back=await call('/mirror',{ticket:front.ticket,checked:$('proofread').checked,withoutText:$('proofread').checked})
    displaySheet('镜像')
    $('verify').hidden=$('pair').hidden=true
    $('stage').hidden=publicSite;$('direction').hidden=$('neg').hidden=false
    $('progress').textContent='两个方向共用同一份图纸，已核对 '+(p.w*p.h)+' 个位置。色号和坐标保持正向阅读。'
  })
  const fileName=direction=>title()+'_'+p.w+'x'+p.h+'_'+direction+'色号总图.png'
  $('pos').onclick=()=>download(front,fileName('正向'))
  $('neg').onclick=()=>download(back,fileName('镜像'))
  $('usage').onclick=()=>processProof('正在核对每个色号的用量…',async()=>{
    const image=await listImage(payload(),palette,watermark)
    download(image,title()+'_'+p.w+'x'+p.h+'_色号清单.png')
    $('progress').textContent='清单已交给浏览器。共 '+used.length+' 色。'
  })
  $('a4').onclick=()=>processProof('正在排版…',async()=>{
    download(await a4Image(side==='正向'?front:back),title()+'_'+p.w+'x'+p.h+'_'+side+'色号总图_A4.png')
    $('progress').textContent='已生成 A4 比例 PNG。密集图纸建议使用原尺寸总图放大查格。'
  })
  $('return').onclick=()=>review.close()
  review.oncancel=e=>{if(waiting)e.preventDefault()}
  review.onclose=()=>{
    if(sheetURL)URL.revokeObjectURL(sheetURL)
    front=back=sheetURL=null;$('sheet').removeAttribute('src')
  }
  $('back').onclick=()=>desk.close()
  const roomTitle=document.title
  desk.onclose=()=>{document.title=roomTitle;flush();finish();space=false}
  const resize=new ResizeObserver(()=>{if(desk.open){queueDraw();drawReference()}})
  resize.observe(board);resize.observe(origin)
  const warn=e=>{if(!closed&&dirty){e.preventDefault();e.returnValue=true}}
  window.addEventListener('beforeunload',warn)
  const session=null
  if(studio)studio({
    desk,inform,download,panel,palette,fingerprint,
    importPhoto:(file,stillOpen)=>loadPhoto(file,file.name.replace(/\.[^.]+$/,'').slice(0,18),false,stillOpen),
    photoFile:()=>image?photoInput:null,
    photoOptions(){
      if(flush()||!image||!p?.photoCandidate)throw Error('请先选一张照片。色号图和草稿保留原码，不重新配色。')
      finish()
      const baseFrame=snapshot(),original=image,current=p,revision=attempt
      const area={...p.photoCandidate.crop}
      function checkSource(){
        if(revision!==attempt||original!==image||current!==p||!desk.open||conversion||timer)throw Error('画布已改变，请重新比较。')
      }
      return {retouched,preview(n,mode,budget,clean){
        checkSource()
        const {w,h}=photoGrid(area,n,limits)
        const candidate=photoCandidate(sample(w,h,area),base,{budget,speckles:clean/100,detailSamples:sample(w*3,h*3,area),
          crop:area,paletteLabel:'PDS-1.0',mode,...photoStyle(mode)})
        const rows=candidate.project.matrix.map(row=>row.map(i=>i===null?null:nameOf(i)))
        return {rows,apply(){
          checkSource()
          referenceWindow=area
          $('w').value=w;$('h').value=h;$('scale').value=100;framing={x:.5,y:.5}
          $('use-limit').checked=$('use-clean').checked=true
          $('style').value=mode;$('limit').value=budget;$('clean').value=clean
          acceptCandidate(w,h,area,candidate,baseFrame)
          switchView('chart');panel('paint')
        }}
      }}
    },
    loadBook(grid){return openProject({...grid,format:'pds-curator/1'})},
    acceptCodes(name,rows,original){
      return openProject({name,rows,reference:fingerprint,format:'pds-curator/1'},original)
    },
    cutBackground(mask,w,h){
      if(w!==p.w||h!==p.h||mask.length!==w*h)throw Error('画布已变化，请重新抠图')
      finish()
      const op=edits()
      for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
        if(mask[i]&&p.matrix[y][x]!==null)op.push([i,p.matrix[y][x],null])
      }
      if(!op.length)return
      replay(p,op,true);rememberEdits(op);switchView('chart');panel('paint')
      inform('已去掉 '+op.length+' 格背景，可整步撤销。')
    },
    focus(x,y,w,h){
      panel('paint')
      position=null
      requestAnimationFrame(()=>{
        const v=view()
        const step=Math.min(90,(v.w-68)/w,(v.h-68)/h)
        zoom=Math.max(1,step/v.fit)
        panX=(p.w/2-x-w/2)*step;panY=(p.h/2-y-h/2)*step;queueDraw()
      })
    },
    read(){
      if(flush())return null
      finish()
      return {...payload(),palette,bitmap:image||trace,area:image?p.photoCandidate.crop:trace?traceCrop():null}
    },
    cut(x,y,w,h){
      if(flush())return
      finish()
      if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<1||h<1||x+w>p.w||y+h>p.h)throw Error('裁剪范围超出画布')
      if(!x&&!y&&w===p.w&&h===p.h)return
      const before=snapshot()
      const slice=grid=>grid.slice(y,y+h).map(row=>row.slice(x,x+w))
      const windowOf=a=>({x:a.x+a.width*x/p.w,y:a.y+a.height*y/p.h,width:a.width*w/p.w,height:a.height*h/p.h})
      const next=fresh(w,h,limits);next.palette=palette;next.selected=p.selected;next.matrix=slice(p.matrix)
      if(image){
        referenceWindow=windowOf(p.photoCandidate.crop)
        next.photoCandidate={...p.photoCandidate,crop:referenceWindow}
        autoGrid=slice(autoGrid);framing={x:.5,y:.5};$('scale').value=100
      }else if(trace)traceWindow=windowOf(traceCrop())
      p=next;$('w').value=w;$('h').value=h
      if(image)remember()
      dispatch(false);retouched=before.retouched;syncDisplay()
      changed(before);panel('paint')
      inform('已裁为 '+w+' × '+h+' 格，保留区内色号不变，可撤销')
    },
    data:()=>({front,back,side,...payload(),palette,watermark})
  })
  try{await demo()}catch(e){desk.remove();clearInterval(session);resize.disconnect();throw e}
  return {
    open(){
      desk.showModal();document.title='制图室 · 拼豆神';lastActive=Date.now();active=true
      tick().then(()=>{drawReference();queueDraw()})
    },
    leave(){
      if(dirty&&!confirm('还有未保存的制图草稿，确定退出吗？'))return false
      closed=true;image?.close();detach();clearInterval(session);resize.disconnect()
      window.removeEventListener('beforeunload',warn)
      return true
    }
  }
}
