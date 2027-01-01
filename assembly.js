import {books,keep,openSaved,readTask,saveTask} from './local-books.js?g6'
import {verifiedPlate} from './edition.js?shelf4'
import {thumbnail} from './projects.js?g6'
import {labelInk} from './model.js?g6'
import {layout,workClock,readView,pinView,alphaInfo,drawSwatchMap} from './work-surface.js'
import {chartReader} from './reader.js?g6'
import {extractLink,requestFile,parsePattern,validateGrid} from './intake.js'

const node=(tag,text,root,cls='')=>{
  const n=document.createElement(tag)
  n.className=cls;n.textContent=text;root.append(n)
  return n
}
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const modes=['按色','按区','按行']
export function assembly(table,{exit,photo}){
  const colors=new Map(table.colors.map(c=>[c.code,c.previewHEX]))
  const room=document.createElement('dialog')
  room.id='bench';room.setAttribute('aria-label','拼豆台')
  room.innerHTML=`<div class="benchHead"><button id="bnBack">‹ 返回</button><strong>拼豆台</strong><span id="bnTitle"></span>
    <button id="bnClock" hidden><time>00:00:00</time><span>暂停</span></button><button id="bnChange">换图纸</button></div>
    <output id="bnNote" role="status"></output>
    <div id="bnMain"></div>
    <input id="bnPick" type="file" hidden accept=".csv,.json,.zip,image/png,image/jpeg,image/webp">
    <dialog id="bnApprove"><h3></h3><figure id="bnPreview" hidden><canvas></canvas><figcaption></figcaption></figure><p></p><button id="bnDirection" hidden></button><div><button id="bnCancel">取消</button><button class="bnGold" id="bnApply">确认</button></div></dialog>`
  document.body.append(room)
  const $=id=>room.querySelector('#bn'+id)
  const body=$('Main'),field=$('Pick'),approve=$('Approve')
  let seq=0,dispose,controller,busy=false,pending,origin
  function tell(msg){$('Note').textContent=msg}
  const error=e=>tell(e.name==='QuotaExceededError'?'本机空间不足，本次进度未写入。':e.message||'操作未完成，请重试')
  function stop(){
    ++seq;dispose?.();dispose=null;controller?.abort();controller=null
    pending=null;if(approve.open)approve.close()
  }
  function change(cls,name){
    stop();body.replaceChildren();body.className=cls;$('Title').textContent=name
    $('Change').hidden=cls==='bnHub';tell('')
    $('Clock').hidden=cls!=='bnWork'
  }
  function confirmStep(title,msg,fn){
    $('Apply').textContent='确认'
    $('Preview').hidden=true; $('Direction').hidden=true;$('Direction').onclick=null
    approve.querySelector('h3').textContent=title;approve.querySelector('p').textContent=msg
    pending=fn;approve.showModal()
  }
  $('Cancel').onclick=()=>approve.close()
  $('Apply').onclick=()=>{const fn=pending;pending=null;approve.close();fn?.()}
  const scan=chartReader({desk:room,palette:table.colors,fingerprint:table.fingerprint,assembly:true,importPhoto(file){photo(file);close();return true},acceptCodes(name,rows,original){
    const parsed=validateGrid({name,rows,reference:table.fingerprint},table)
    original?.bitmap?.close();inspect(parsed);return true
  }},()=>{})
  function close(){
    if(busy){tell('正在保存制作进度，请稍候');return}
    stop();room.querySelector('#chartReader[open]')?.close()
    room.close();exit(origin)
  }
  $('Back').onclick=close
  room.oncancel=e=>{e.preventDefault();close()}
  // The studio may remain open underneath this modal. Never forward a
  // production shortcut to its document-wide drawing history.
  room.addEventListener('keydown',e=>e.stopPropagation())
  // Making the progress panel inert during IDB writes temporarily sends focus
  // to BODY. Send those events to the active modal, not the document editor.
  window.addEventListener('keydown',e=>{
    if(!room.open||e.target!==document.body)return
    e.stopPropagation()
    if(!busy)roomShortcut?.(e)
  },true)
  let roomShortcut
  $('Change').onclick=()=>{if(!busy)hub()}
  function hub(){
    change('bnHub','')
    body.innerHTML=`<section class="bnIntro">
      <p class="bnKicker">拼豆神　／　照图拼豆</p>
      <h2>今天，拼哪一幅？</h2>
      <button id="bnFile" class="bnDrop"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 23v9q0 4 4 4h24q4 0 4-4v-9M20 26V4m-9 9 9-9 9 9"/></svg><span><b>打开图纸</b><small>选文件，或把图拖到这里 · 可粘贴</small></span><span>↗</span></button>
      <p class="bnRoute">有图就能先放大看。带色号的图可以核对编号，照片可以重新配色。ZIP、CSV、制图室 JSON 直接读格。</p>
      <div class="bnUrl"><input id="bnUrl" aria-label="图纸链接或分享文字" placeholder="粘贴图纸网址或分享文字" maxlength="4096"><button id="bnFetch">读取链接</button></div>
      <a id="bnSource" target="_blank" rel="noopener noreferrer" hidden></a>
      <p id="bnExplain"><button id="bnOCR">识别带色号的图</button>　进度和用时只存在这个浏览器。</p>
    </section><section class="bnRecent"><h3>接着拼</h3><div id="bnHistory"></div></section>`
    $('File').onclick=()=>field.click()
    $('OCR').onclick=()=>scan()
    const tag=seq
    $('Fetch').onclick=()=>{if(controller){controller.abort();return}link($('Url').value)}
    $('Url').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('Fetch').click()}
    $('Url').oninput=()=>{$('Source').hidden=true;controller?.abort();tell('')}
    books().then(items=>{
      if(tag!==seq)return
      const root=$('History')
      if(!items.length){
        root.previousElementSibling.textContent='从一件作品开始'
        const b=node('button','去图纸馆挑选　→',root)
        b.onclick=()=>{if(origin==='#gallery')close();else location.replace('#gallery')}
        fetch('./catalog.json').then(r=>r.json()).then(sheets=>{
          if(tag!==seq||!sheets.some(w=>w.name==='驯雪'&&w.normal==='./books/004-normal.png'&&w.mirror==='./books/004-mirror.png'))return
          const intro=node('div','',root,'bnSample')
          root.prepend(intro)
          intro.innerHTML='<img src="./plates/004.webp" alt="驯雪"><div><strong>驯雪</strong><span>104 × 104 格 · 27 色</span><button class="bnGold">正向</button><button>镜像</button></div>'
          intro.querySelectorAll('button').forEach((choice,i)=>{
            choice.onclick=()=>link(new URL('./books/004-'+(i?'mirror':'normal')+'.png',location.href).href)
          })
        }).catch(()=>{})
      }
      for(const m of items.sort((a,b)=>(b.touched||b.savedAt)-(a.touched||a.savedAt))){
        const b=node('button','',root,'bnRecentBook')
        const img=node('img','',b);img.alt='';img.src=m.thumb
        const label=node('span',m.name,b)
        node('small',m.w+' × '+m.h+'　·　'+m.progress+' / '+m.count+' 颗',label)
        node('b','继续　›',b)
        b.onclick=()=>openSaved(m.id,table.fingerprint).then(grid=>{if(tag===seq)return start(m,grid)}).catch(error)
      }
    }).catch(error)
  }
  async function link(message){
    if(controller)return
    const tag=seq
    let token
    try{
      const {url,platform,host}=extractLink(message)
      const a=$('Source')
      a.hidden=false;a.href=url;a.textContent='打开'+(platform||host)+'原链接 ↗'
      if(platform){tell(platform+'分享的是帖子。请打开原帖，保存获准使用的图纸，再点「打开图纸」或粘贴图片。');return}
      tell('正在读取 '+host+' …');$('Fetch').textContent='取消读取'
      token=controller=new AbortController()
      const source=new URL(url)
      // In the local preview, an exact link to a published master can be
      // opened from this site's copy. Never map arbitrary paths or origins.
      const match=source.origin==='https://uner9895-blip.github.io'&&
        /^\/pindoushen\/(books\/\d{3}-(?:normal|mirror)\.png)$/.exec(source.pathname)
      const local=match&&location.hostname==='127.0.0.1'
      const same=source.origin===location.origin&&/^\/pindoushen\/books\/(\d{3}-(?:normal|mirror)\.png)$/.exec(source.pathname)
      const book=local?match[1].slice(6):same?.[1]
      if(book&&window.pdsBookAccess){
        $('Source').hidden=true
        window.pdsBookAccess(book,async()=>{
          if(seq!==tag)return
          const response=await window.pdsOriginal(book)
          if(!response.ok){tell('请刷新后核对登录和领取状态');return}
          const blob=await response.blob()
          if(seq===tag)await receive(new File([blob],book,{type:'image/png'}),true)
        })
        tell('请选择是否领取图纸')
        return
      }
      const file=await requestFile(local?new URL(match[1],location.href).href:url,token.signal)
      if(seq===tag)await receive(file,!!local)
    }catch(e){if(seq===tag)error(e)}
    finally{if(controller===token){controller=null;if($('Fetch'))$('Fetch').textContent='读取链接'}}
  }
  function inspect(data,alternate=data.alternate){
    const {grid,count,direction,unbound,legacy}=data
    const {name,rows}=grid
    const detail=name+'　'+rows[0].length+' × '+rows.length+' 格 · '+count+' 颗'+(direction==='mirror'&&!name.endsWith('镜像')?' · 镜像':'')
    const paletteNote=legacy?.length?'这张旧图有 '+legacy.length+' 个色号的色样与本室不同。保留原编号和空位，屏幕使用本室 313 色表，配豆请对照原图。':
      unbound?'CSV 没有色板身份。请确认使用拼豆神 313 色表，其他色板请勿套用。':''
    const source=data.reconstructed?'按总图、分区和用量清单还原。':''
    confirmStep('核对图纸',detail+'。'+source+paletteNote+'开始后自动计时。同名同图会接着上次的进度。',async()=>{
      if(busy)return
      busy=true
      try{const info=await keep(grid,'拼豆台',thumbnail(rows,colors),count);await start(info,grid)}
      catch(e){error(e)}finally{busy=false}
    })
    const area=rows.length*rows[0].length,empty=area-count
    const preview=$('Preview')
    preview.hidden=false
    drawSwatchMap(preview.querySelector('canvas'),rows,colors)
    if(alternate){
      $('Direction').hidden=false
      $('Direction').textContent=direction==='mirror'?'改用正向':'改用镜像'
      $('Direction').onclick=()=>{approve.close();inspect(alternate,data)}
    }
    preview.querySelector('figcaption').textContent=empty?'方格底不用拼 · '+empty.toLocaleString('zh-CN')+' 个空位不计入用量':'满底图纸 · 每格都有豆'
    $('Apply').textContent=legacy?.length?'保留原码，按本室色表查看':'开始拼豆'
  }
  async function receive(file,local=false,shelfSize){
    if(!file||busy)return
    controller?.abort()
    const tag=++seq
    tell('正在读取 '+file.name)
    try{
      if(/(png|jpe?g|webp)$/i.test(file.type)||/\.(png|jpe?g|webp)$/i.test(file.name)){
        if(file.size>36*1024**2)throw Error('图片超过 36 MiB，请先裁切')
        const image=await createImageBitmap(file).catch(()=>{throw Error('无法读取图片，请使用清晰的 PNG、JPG 或 WebP')})
        if(tag!==seq){image.close();return}
        if(image.width*image.height>64000000){image.close();throw Error('图片太大，请先裁切')}
        let exact
        try{exact=await verifiedPlate(file,image,table.colors)}
        catch{ /* Unknown edition: keep original viewer and manual review available. */ }
        if(tag!==seq){image.close();return}
        showImage(image,file,exact,local,shelfSize)
      }else{
        const data=await parsePattern(file,table)
        if(seq===tag){tell('已读取逐格数据，等待确认');inspect(data)}
      }
    }catch(e){if(tag===seq)error(e)}
    finally{if(tag===seq&&$('Fetch'))$('Fetch').textContent='读取链接'}
  }
  field.onchange=()=>{receive(field.files[0]);field.value=''}
  room.addEventListener('paste',e=>{
    if(!room.open||room.querySelector('dialog[open]')||body.className!=='bnHub')return
    const file=e.clipboardData.files[0]
    if(file){e.preventDefault();receive(file)}
    else if(e.target!==$('Url')){const txt=e.clipboardData.getData('text');if(txt){e.preventDefault();$('Url').value=txt.slice(0,4096);$('Url').focus()}}
  })
  room.ondragover=e=>e.preventDefault()
  room.ondragenter=()=>{if($('File'))$('File').classList.add('over')}
  room.ondragleave=e=>{if(!room.contains(e.relatedTarget))$('File')?.classList.remove('over')}
  room.ondrop=e=>{e.preventDefault();$('File')?.classList.remove('over');if(body.className==='bnHub'&&!room.querySelector('dialog[open]'))receive(e.dataTransfer.files[0])}
  function showImage(image,file,exact,local,shelfSize){
    change('bnImage',exact?.name||file.name)
    const {empty,partial,total}=exact?{}:alphaInfo(image)
    const clear=empty>0
    body.innerHTML=`<div id="bnView" class="bnWell"><img alt="原图查阅"></div>
      <div class="bnPhotoRail"><div class="bnTools">
      <button id="bnOut" aria-label="缩小">−</button><button id="bnFit">全图</button><button id="bnIn" aria-label="放大">＋</button>
      <button id="bnGround">切换底色</button></div>
      <div class="bnDecide"><button id="bnScan" class="bnGold">有编号 · 核对色号</button><button id="bnPhoto">无编号 · 照片转图</button></div></div>`
    const ground=$('View')
    ground.dataset.paper=clear||partial?'grid':'ink'
    $('Ground').onclick=()=>{
      ground.dataset.paper=({ink:'grid',grid:'paper',paper:'ink'})[ground.dataset.paper]
      $('Ground').textContent=({ink:'深底',grid:'方格底',paper:'浅底'})[ground.dataset.paper]+' ⇄'
    }
    if(clear||partial) $('Ground').textContent='方格底 ⇄'
    $('Scan').disabled=$('Photo').disabled=!exact&&empty===total
    tell((local?'本站图纸副本 · ':'')+(exact?(exact.reconstructed?'已按分区和清单还原 · ':'已核对原图 · ')+exact.region.cols+' × '+exact.region.rows+' 格，'+new Set(exact.rows.flat().filter(Boolean)).size+' 色。'+(exact.legacy?.length?'旧图色样有差异，请先核对色表。':'可开始拼豆。'):
      !exact&&empty===total?'整张图都是透明的，请换一张有内容的图。':
      clear?'方格底是透明处，转图时留空。白色图案会保留。边缘以转图后显示的空位为准。':
      partial?'有半透明边缘，转图后请检查轮廓。底色切换只影响显示。':
      shelfSize?'已带入 '+shelfSize.replace('x',' × ')+' 格。可直接看原图，或核对色号后按色、分区拼。':
      '可以直接放大看图。白底也可能是白豆，转图后可用「去背景」手动选择。'))
    const url=URL.createObjectURL(file),img=body.querySelector('img')
    img.src=url;img.draggable=false
    const {width,height}=image
    const view=viewport($('View'),width,height,({x,y,d})=>{
      img.style.width=width*d+'px';img.style.height=height*d+'px';img.style.transform='translate('+x+'px,'+y+'px)'
    },null,6)
    image.close()
    dispose=()=>{URL.revokeObjectURL(url);view.close()}
    if(exact){
      $('Scan').textContent=exact.legacy?.length?'核对旧图色表':'开始拼豆'
      $('Scan').onclick=()=>inspect({...validateGrid({...exact,reference:table.fingerprint},table),direction:exact.direction,legacy:exact.legacy,reconstructed:exact.reconstructed})
      $('Photo').textContent='查看识别结果'
      $('Photo').onclick=()=>scan(file)
    }else{
      $('Scan').onclick=()=>scan(file,shelfSize)
      if(shelfSize)$('Photo').hidden=true
      if(clear){$('Photo').classList.add('bnGold');$('Scan').classList.remove('bnGold')}
      $('Photo').onclick=()=>{photo(file);close()}
    }
  }
  function viewport(well,w,h,paint,tap,limit=88){
    let d=0,x=0,y=0,fit,ww,hh,dirty=0,moved=false,selected
    const hands=new Map()
    function draw(){
      x=w*d<=ww?(ww-w*d)/2:clamp(x,ww-w*d,0)
      y=h*d<=hh?(hh-h*d)/2:clamp(y,hh-h*d,0)
      if(!dirty)dirty=requestAnimationFrame(()=>{dirty=0;paint({x,y,d,ww,hh})})
    }
    function reset(){d=Math.min(fit,limit);draw()}
    function resize(){
      const cx=(ww/2-x)/d,cy=(hh/2-y)/d
      const wasFit=!d||d<=fit+.001
      const pinned=selected&&x+selected[0]*d>=-.01&&x+(selected[0]+1)*d<=ww+.01&&
        y+selected[1]*d>=-.01&&y+(selected[1]+1)*d<=hh+.01
      ww=well.clientWidth;hh=well.clientHeight
      if(!ww||!hh)return
      fit=Math.min(ww/w,hh/h,limit)
      if(wasFit)return reset()
      d=Math.max(fit,d);x=ww/2-cx*d;y=hh/2-cy*d
      if(pinned){x=ww/2-(selected[0]+.5)*d;y=hh/2-(selected[1]+.5)*d}
      draw()
    }
    function scale(k,a=ww/2,b=hh/2){
      const next=clamp(d*k,fit,Math.max(fit,limit))
      x=a-(a-x)*next/d;y=b-(b-y)*next/d;d=next;draw()
    }
    $('Fit').onclick=reset;$('In').onclick=()=>scale(1.45);$('Out').onclick=()=>scale(1/1.45)
    function point(e){const r=well.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
    well.onwheel=e=>{e.preventDefault();scale(Math.exp(-clamp(e.deltaY,-180,180)*.0027),...point(e))}
    let base
    well.onpointerdown=e=>{
      if(e.button||hands.size===2)return
      const p=point(e);well.setPointerCapture(e.pointerId)
      if(!hands.size){moved=false;base=p}else moved=true
      hands.set(e.pointerId,p)
    }
    well.onpointermove=e=>{
      const p=point(e),prev=hands.get(e.pointerId)
      if(!prev)return
      if(!moved&&Math.hypot(p[0]-base[0],p[1]-base[1])<5)return
      moved=true
      if(hands.size===2){
        const other=[...hands.values()].find(v=>v!==prev)
        const len=v=>Math.max(1,Math.hypot(other[0]-v[0],other[1]-v[1]))
        scale(len(p)/len(prev),...other)
      }else{x+=p[0]-prev[0];y+=p[1]-prev[1];draw()}
      hands.set(e.pointerId,p)
    }
    well.onpointerup=e=>{
      if(!hands.delete(e.pointerId)||moved||!tap)return
      const [a,b]=point(e),col=Math.floor((a-x)/d),row=Math.floor((b-y)/d)
      if(col>=0&&col<w&&row>=0&&row<h)tap(col,row)
    }
    well.onlostpointercapture=well.onpointercancel=e=>{hands.delete(e.pointerId)}
    const watch=new ResizeObserver(resize);watch.observe(well);resize()
    return {draw,focus(cx,cy,magnify=false){
      selected=[cx,cy]
      if(magnify)d=Math.min(limit,Math.max(34,d))
      if(magnify||x+cx*d<0||x+(cx+1)*d>ww)x=ww/2-(cx+.5)*d
      if(magnify||y+cy*d<0||y+(cy+1)*d>hh)y=hh/2-(cy+.5)*d
      draw()
    },close:()=>{watch.disconnect();cancelAnimationFrame(dirty)}}
  }
  async function start(meta,grid){
    const tag=seq,{id,w,h}=meta,{rows}=grid
    validateGrid(grid,table)
    let task=await readTask(id,grid)
    if(tag!==seq||!room.open)return
    change('bnWork',grid.name+'　'+w+' × '+h)
    const bookmark=readView(id,task.version)||task
    let plan=layout(w,h,bookmark.layout)
    let board=plan.at(bookmark.board)||plan.at(-1)
    let mode=modes.includes(bookmark.mode)?bookmark.mode:'按区'
    let current=bookmark.cursor??-1,target=bookmark.value
    let method=['one','right','down'].includes(bookmark.method)?bookmark.method:'one'
    let ready=[],eligible=[],undo=[],redo=[],view,paper,hover=null,region,recall=bookmark.quiet??matchMedia('(max-width:820px)').matches
    const clock=workClock(id,$('Clock'),task.done===meta.count)
    body.innerHTML=`<div class="bnChart">
      <div class="bnTools benchBar">
      <button id="bnWhole">整图</button><button id="bnSplit">分区</button>
      <button id="bnPrevBoard" aria-label="上一分区">‹</button><select id="bnBoard" aria-label="当前分区"></select><button id="bnNextBoard" aria-label="下一分区">›</button>
      <button id="bnOut" aria-label="缩小">−</button><button id="bnFit">适应</button><button id="bnIn" aria-label="放大">＋</button>
      <button id="bnFocus">定位</button><button id="bnReadOnly">只看图</button></div>
      <div class="bnPad"><canvas id="bnX" aria-hidden="true"></canvas><canvas id="bnY" aria-hidden="true"></canvas>
        <div class="bnWell" id="bnView"><canvas id="bnCanvas" aria-label="点格查看，拖动平移，滚轮或双指缩放"></canvas><i id="bnCross" hidden></i></div>
      </div>
      <div class="bnFooter"><span id="bnRange"></span><span id="bnCount"></span></div></div>
    <aside><div class="bnReading"><b id="bnCode"></b><div><strong id="bnPos"></strong><small id="bnStep"></small></div><button id="bnAtlas" title="查看全图并切换分区" aria-label="查看全图并切换分区"><img alt=""><i></i></button></div>
      <dialog id="bnAtlasSheet" aria-label="选择拼豆范围"><p><span id="bnAtlasName"></span><button id="bnAtlasClose">取消</button></p>
        <div class="bnSizes"><button data-side="26">26×26</button><button data-side="29">29×29</button><button data-side="52">52×52</button><button data-equal="2">四等分</button><button data-equal="3">九宫格</button></div>
        <form id="bnDims"><label>宽 <input id="bnWidth" required type="number" min="1" max="1040" inputmode="numeric"></label> × <label>高 <input id="bnHeight" type="number" required min="1" max="1040" inputmode="numeric"></label> 格 <button>预览分区</button></form>
        <div id="bnSplitInfo"></div><div id="bnPickBoard"><img alt="全图分区，点选一块开始拼"><canvas aria-hidden="true"></canvas><i></i></div>
        <div class="bnTools"><button id="bnAll">看整张图</button><button id="bnJump" class="bnGold">进入选区</button></div>
      </dialog>
      <div id="bnModes" class="bnTools"></div>
      <div class="bnSwatchTitle"><span id="bnScope"></span><button id="bnMore">全部色号</button></div>
      <div id="bnSwatches" aria-label="点色号高亮，再点恢复全色"></div>
      <dialog id="bnDrawer" aria-label="按色号查找"><header><strong>选择色号</strong><button id="bnDismiss">返回</button></header>
        <input id="bnSearch" placeholder="搜色号，例如 H16" type="search" aria-label="搜色号"><div id="bnAllColors"></div></dialog>
      <div class="bnOptions"><select id="bnTarget" aria-label="当前分组"></select>
        <select id="bnKind" aria-label="一次标记多少颗"><option value="one">逐颗标记</option><option value="right">向右同色连拼</option><option value="down">向下同色连拼</option></select></div>
      <div id="bnRun"></div><div class="bnMove"><button id="bnPrev">上一格</button><button id="bnMark" class="bnGold">标记完成</button><button id="bnNext">下一格</button></div>
      <div class="bnTools bnSave"><button id="bnBatch">完成本组</button><button id="bnUndo">撤销</button><button id="bnRedo">重做</button></div>
      <progress id="bnProgress"></progress>
    </aside>`
    const g=$('Canvas').getContext('2d'),kind=$('Kind')
    const atlas=$('Atlas'),pick=$('PickBoard'),drawer=$('Drawer')
    const locate=(frame,p)=>{
      Object.assign(frame.querySelector('i').style,{left:p.x/w*100+'%',top:p.y/h*100+'%',width:p.w/w*100+'%',height:p.h/h*100+'%'})
    }
    for(const frame of [atlas,pick]){
      frame.querySelector('img').src=meta.thumb
      frame.style.aspectRatio=w+' / '+h
    }
    atlas.style.width='calc(var(--mini) * '+Math.max(.16,Math.min(w/h,1))+')'
    pick.style.width='min(78vw,520px,'+Math.max(1,34*w/h)+'dvh)'
    let draft,proposed
    function partition(s,editing=false){
      $('Jump').disabled=false
      pick.removeAttribute('aria-disabled')
      draft=layout(w,h,s)
      const at=current<0?board.y*w+board.x:current
      proposed=draft.locate(at%w,Math.floor(at/w))||draft.at(0)
      const dims=draft.setting
      if(!editing){
        $('Width').value=dims.equal?'':dims.width
        $('Height').value=dims.equal?'':dims.height
      }
      for(const b of body.querySelectorAll('.bnSizes button')){
        const active=dims.equal?+b.dataset.equal===dims.equal:dims.width===dims.height&&dims.width===+b.dataset.side
        b.setAttribute('aria-pressed',String(active))
      }
      $('SplitInfo').textContent=draft.title+' · '+draft.count+' 区 · 点图直接进入'
      $('Jump').textContent='进入 '+proposed.id+' 区'
      const canvas=pick.querySelector('canvas'),ctx=canvas.getContext('2d')
      canvas.width=Math.max(2,Math.round(960*w/Math.max(w,h)))
      canvas.height=Math.max(2,Math.round(960*h/Math.max(w,h)))
      ctx.lineWidth=2;ctx.strokeStyle='#fff9dc';ctx.shadowColor='#18152e';ctx.shadowBlur=4
      ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.font='bold 30px Arial'
      for(const x of draft.xs){ctx.beginPath();ctx.moveTo(x*canvas.width/w,0);ctx.lineTo(x*canvas.width/w,canvas.height);ctx.stroke()}
      for(const y of draft.ys){ctx.beginPath();ctx.moveTo(0,y*canvas.height/h);ctx.lineTo(canvas.width,y*canvas.height/h);ctx.stroke()}
      if(draft.count<=36)for(let i=0;i<draft.count;i++){
        const q=draft.at(i)
        if(q.w*canvas.width/w>55&&q.h*canvas.height/h>35)ctx.fillText(q.id,(q.x+q.w/2)*canvas.width/w,(q.y+q.h/2)*canvas.height/h)
      }
      locate(pick,proposed)
    }
    atlas.onclick=$('Split').onclick=()=>{
      if(busy)return
      $('AtlasName').textContent='选择底板或分区尺寸'
      partition(plan.setting)
      $('AtlasSheet').showModal()
    }
    function dimensions(){
      if(!$('Dims').checkValidity()){
        $('Jump').disabled=true;pick.setAttribute('aria-disabled','true')
        $('SplitInfo').textContent='请分别填写 1 到 1040 的整数宽高'
        return
      }
      partition({width:+$('Width').value,height:+$('Height').value},true)
    }
    $('Dims').oninput=dimensions
    $('Dims').onsubmit=e=>{e.preventDefault();dimensions()}
    for(const b of body.querySelectorAll('.bnSizes button'))b.onclick=()=>partition({width:+b.dataset.side,height:+b.dataset.side,equal:+b.dataset.equal})
    $('AtlasClose').onclick=()=>$('AtlasSheet').close()
    function applyPlan(p){
      plan=draft;$('AtlasSheet').close()
      goTo(p)
    }
    $('All').onclick=()=>applyPlan(draft.at(-1))
    $('Jump').onclick=()=>applyPlan(proposed)
    pick.onclick=e=>{
      if($('Jump').disabled)return
      const rect=pick.getBoundingClientRect()
      const x=clamp(Math.floor((e.clientX-rect.left)*w/rect.width),0,w-1)
      const y=clamp(Math.floor((e.clientY-rect.top)*h/rect.height),0,h-1)
      const part=draft.locate(x,y)
      if(part)applyPlan(part)
    }
    const compact=matchMedia('(max-width:600px)')
    function boards(){
      // Large walls navigate by thumbnail or neighbouring boards, without a huge select.
      const around=Math.max(0,board.index)
      const list=[new Option('整图',-1)]
      for(let i=0;i<plan.count;i++){
        if(plan.count>500&&i>0&&i<plan.count-1&&Math.abs(i-around)>30){
          if(i<around-30)i=around-31
          else i=plan.count-2
          continue
        }
        const q=plan.at(i)
        list.push(new Option(q.id+(compact.matches?'':'  '+q.w+'×'+q.h),i))
      }
      $('Board').replaceChildren(...list)
      $('Board').value=board.index
    }
    compact.addEventListener('change',boards)
    const selected=()=>mode==='按色'&&colors.has(target)
    const cod=i=>rows[Math.floor(i/w)]?.[i%w]
    const matches=i=>mode==='按区'||(mode==='按色'?cod(i)===target:Math.floor(i/w)===+target)
    const remember=()=>pinView(id,{version:task.version,layout:plan.setting,board:board.index,mode,value:target,cursor:current,method,quiet:recall})
    window.addEventListener('pagehide',remember)
    function goTo(p,reset=true){
      if(!p||busy&&reset)return
      board=p;boards();locate(atlas,p)
      $('Whole').setAttribute('aria-pressed',String(p.index===-1))
      $('Split').setAttribute('aria-pressed',String(p.index!==-1))
      $('Board').title='当前 '+p.id+' · '+plan.title
      body.classList.toggle('whole',p.index===-1)
      $('Range').textContent='全图行 '+(p.y+1)+'–'+(p.y+p.h)+'　列 '+(p.x+1)+'–'+(p.x+p.w)
      if(reset&&mode==='按行'&&!(+target>=p.y&&+target<p.y+p.h))target=String(p.y)
      view?.close()
      hover=null;$('Cross').hidden=true
      view=viewport($('View'),p.w,p.h,draw,select)
      configure()
    }
    let colorList=[],unmade
    function choose(code){
      if(busy)return
      if(mode==='按色'&&target===code){mode='按区';target=null}
      else{mode='按色';target=code;current=-1}
      configure()
    }
    function fillColors(root,filter=''){
      const frag=document.createDocumentFragment()
      for(const [code,n] of colorList){
        if(!code.includes(filter.trim().toUpperCase()))continue
        const left=unmade.get(code)||0,b=node('button',code,frag)
        b.style.setProperty('--chip',colors.get(code));b.dataset.code=code
        b.setAttribute('aria-pressed',String(mode==='按色'&&code===target))
        b.title=code+' · 余 '+left+' / '+n
        b.setAttribute('aria-label',code+' 还剩 '+left+' 颗')
        node('small',left?String(left):'✓',b)
        b.onclick=()=>{if(drawer.open)drawer.close();choose(code)}
      }
      root.replaceChildren(frag)
      if(!root.children.length)root.textContent=filter?'这里没有这个色号':'这个区没有要拼的豆子'
    }
    $('More').onclick=()=>{
      $('Search').value='';fillColors($('AllColors'));drawer.showModal()
    }
    $('Search').oninput=()=>fillColors($('AllColors'),$('Search').value)
    $('Dismiss').onclick=()=>drawer.close()
    function configure(){
      const counts=new Map(),p=board
      unmade=new Map()
      for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++){
        const code=rows[y][x]
        if(!code)continue
        counts.set(code,(counts.get(code)||0)+1)
        if(!task.mask[y*w+x])unmade.set(code,(unmade.get(code)||0)+1)
      }
      colorList=[...counts].sort((a,b)=>b[1]-a[1])
      if(mode==='按色'&&!selected())target=colorList.find(([c])=>unmade.has(c))?.[0]||colorList[0]?.[0]
      if(mode==='按行'&&!(+target>=p.y&&+target<p.y+p.h&&target!=null))target=String(p.y)
      const pick=$('Target')
      pick.replaceChildren();pick.hidden=mode==='按区'
      // A board with none of the chosen colour must not silently switch colour.
      if(mode==='按色'){
        if(selected()&&!counts.has(target))pick.append(new Option(target+' · 这区没有',target))
        for(const [code,n] of colorList)pick.append(new Option(code+'　余 '+(unmade.get(code)||0)+' / '+n,code))
      }
      if(mode==='按行')for(let y=p.y;y<p.y+p.h;y++)pick.append(new Option('第 '+(y+1)+' 行',y))
      pick.value=target
      for(const b of $('Modes').children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
      $('Scope').textContent=p.id+' · '+counts.size+' 色　数字为剩余颗数'
      const strip=$('Swatches'),scroll=[strip.scrollLeft,strip.scrollTop]
      fillColors(strip);strip.scrollTo(...scroll)
      const chip=strip.querySelector('[aria-pressed=true]')
      if(chip){
        const rect=chip.getBoundingClientRect(),port=strip.getBoundingClientRect()
        if(rect.left<port.left||rect.right>port.right)strip.scrollLeft+=rect.left-port.left-4
        if(rect.top<port.top||rect.bottom>port.bottom)strip.scrollTop+=rect.top-port.top-4
      }
      eligible=[];ready=[];paper=null
      for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++){
        const i=y*w+x
        if(!rows[y][x]||!matches(i))continue
        eligible.push(i)
        if(!task.mask[i])ready.push(i)
      }
      if(!eligible.includes(current))current=ready[0]??eligible[0]??-1
      update()
    }
    function select(x,y){
      if(busy)return
      const i=(board.y+y)*w+board.x+x
      if(!cod(i)){tell('行 '+(board.y+y+1)+' · 列 '+(board.x+x+1)+' 是空位，不用拼。');return}
      if(selected()&&target!==cod(i)){
        tell('这里是 '+cod(i)+'，仍在找 '+target+'。要换色请点下方色号。');return
      }
      current=i
      if(mode==='按行'&&String(Math.floor(i/w))!==target){target=String(Math.floor(i/w));configure()}
      else update()
    }
    function focus(zoom=false){
      if(current>=0)view.focus(current%w-board.x,Math.floor(current/w)-board.y,zoom)
    }
    function step(sign){
      if(busy||!eligible.length)return
      const order=ready.length?ready:eligible
      current=sign>0?order.find(i=>i>current)??order[0]:order.findLast(i=>i<current)??order.at(-1)
      update()
    }
    function run(){
      if(current<0||task.mask[current])return []
      const group=[current]
      if(method==='one')return group
      const stride=method==='down'?w:1
      for(let i=current+stride;group.length<12&&i<w*h&&cod(i)===cod(current)&&matches(i)&&!task.mask[i];i+=stride){
        if(i%w>=board.x+board.w||i%w<board.x||Math.floor(i/w)>=board.y+board.h||method==='right'&&Math.floor(i/w)!==Math.floor(current/w))break
        group.push(i)
      }
      return group
    }
    function update(){
      const color=cod(current),qty=run().length,active=color||(selected()?target:null)
      $('Code').textContent=active||'—'
      $('Code').style.background=active?colors.get(active):'#213746'
      $('Code').style.color=active?labelInk(colors.get(active)):'#fff'
      $('Pos').textContent=color?'行 '+(Math.floor(current/w)+1)+'　列 '+(current%w+1):active?'这区没有 '+active:'这里不用拼'
      $('Step').textContent=(task.mask[current]?'此格已拼 · ':'')+(mode==='按色'?'该色':mode==='按行'?'该行':'当前范围')+'剩 '+ready.length+' / '+eligible.length
      $('Count').textContent='已拼 '+task.done+' / '+meta.count
      $('Progress').max=meta.count;$('Progress').value=task.done
      $('Run').textContent=method==='one'?'同一色号再点一次，恢复全色。':(method==='down'?'向下':'向右')+'连续同色 '+qty+' 颗 · 碰到空位、已拼或异色就停'
      $('Mark').textContent=task.mask[current]?'取消本格':qty>1?'连拼 '+qty+' 颗':'标记完成'
      $('PrevBoard').disabled=board.index<=0;$('NextBoard').disabled=board.index===plan.count-1
      $('Mark').disabled=$('Focus').disabled=$('Prev').disabled=$('Next').disabled=!color
      $('Undo').disabled=!undo.length;$('Redo').disabled=!redo.length
      $('Batch').disabled=!ready.length
      $('Batch').textContent=mode==='按色'?'完成此色':mode==='按行'?'完成此行':board.index===-1?'完成整图':'完成此区'
      body.classList.toggle('reading',recall)
      $('ReadOnly').setAttribute('aria-pressed',String(recall))
      $('ReadOnly').textContent=recall?'记进度':'只看图'
      clock.done(task.done===meta.count)
      focus();view.draw()
    }
    const well=$('View'),cross=$('Cross'),range=$('Range')
    let baseRange=''
    function hideGuide(){
      if(!cross.hidden){cross.hidden=true;range.textContent=baseRange}
    }
    well.addEventListener('pointermove',e=>{
      if(!region||e.buttons||e.pointerType==='touch'){hideGuide();return}
      const {x,y,d}=region,r=well.getBoundingClientRect()
      const col=Math.floor((e.clientX-r.left-x)/d),row=Math.floor((e.clientY-r.top-y)/d)
      if(col<0||row<0||col>=board.w||row>=board.h){hideGuide();return}
      const i=(board.y+row)*w+board.x+col
      if(!cross.hidden&&hover===i)return
      if(cross.hidden)baseRange=range.textContent
      hover=i;cross.hidden=false
      Object.assign(cross.style,{left:(x+col*d)+'px',top:(y+row*d)+'px',width:d+'px',height:d+'px'})
      range.textContent='行 '+(board.y+row+1)+'　列 '+(board.x+col+1)+'　'+(cod(i)||'空位 · 不用拼')
    })
    well.addEventListener('pointerleave',hideGuide)
    well.addEventListener('pointerdown',hideGuide)
    function rulers(x,y,d,ww,hh,ratio){
      for(const horizontal of [true,false]){
        const c=$(horizontal?'X':'Y')
        const width=horizontal?ww:28,height=horizontal?20:hh
        if(c.width!==Math.round(width*ratio))c.width=Math.round(width*ratio)
        if(c.height!==Math.round(height*ratio))c.height=Math.round(height*ratio)
        const a=c.getContext('2d')
        a.setTransform(ratio,0,0,ratio,0,0);a.clearRect(0,0,width,height)
        a.font='600 11px Arial';a.textAlign='center';a.textBaseline='middle'
        const start=horizontal?board.x:board.y,len=horizontal?board.w:board.h
        const offset=horizontal?x:y,max=horizontal?ww:hh
        const spacing=horizontal?(start+len>=1000?34:29):17
        const gap=[1,5,10,20,26,52,104,208,520].find(n=>n*d>=spacing)||1040
        const pad=horizontal?14:6
        const labelAt=i=>clamp(offset+(i+.5)*d,pad,max-pad)
        const last=labelAt(len-1),lastVisible=offset+(len-.5)*d<=max
        let prev=-Infinity
        for(let i=0;i<len;i++){
          const t=offset+(i+.5)*d,n=start+i+1
          if(t<0||t>max||i!==0&&i!==len-1&&n%gap)continue
          const pos=labelAt(i)
          if(pos-prev<spacing||lastVisible&&i!==0&&i!==len-1&&last-pos<spacing)continue
          prev=pos;a.fillStyle='#c3d4dc'
          a.fillText(n,horizontal?pos:14,horizontal?10:pos,horizontal?28:26)
        }
      }
    }
    function draw({x,y,d,ww,hh}){
      region={x,y,d};hideGuide()
      const cn=$('Canvas'),ratio=Math.min(2,devicePixelRatio)
      const cw=Math.round(ww*ratio),ch=Math.round(hh*ratio)
      if(cn.width!==cw||cn.height!==ch){cn.width=cw;cn.height=ch}
      g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,ww,hh)
      const bx=Math.floor(x),by=Math.floor(y)
      const inkRect=[bx,by,Math.ceil(x+d*board.w)-bx,Math.ceil(y+d*board.h)-by]
      const backing=inkRect.join(',')
      if(cn.dataset.inkRect!==backing){
        cn.style.background='linear-gradient(#081521,#081521) '+bx+'px '+by+'px / '+inkRect[2]+'px '+inkRect[3]+'px no-repeat'
        cn.dataset.inkRect=backing
      }
      rulers(x,y,d,ww,hh,ratio)
      const group=new Set(run())
      const startX=Math.max(0,Math.floor(-x/d)),startY=Math.max(0,Math.floor(-y/d))
      const endX=Math.min(board.w,Math.ceil((ww-x)/d)),endY=Math.min(board.h,Math.ceil((hh-y)/d))
      if(d<4||(endX-startX)*(endY-startY)>120000){
        if(!paper){
          paper=document.createElement('canvas')
          drawSwatchMap(paper,rows,colors)
          const a=paper.getContext('2d'),pixels=a.getImageData(0,0,w,h)
          for(let i=0;i<w*h;i++){
            if(!pixels.data[i*4+3])continue
            if(!matches(i))pixels.data[i*4+3]=32
            else if(task.mask[i])pixels.data[i*4+3]=85
            else if(mode!=='按区'){
              // Use a locating light in the overview. The swatch and chart data stay exact.
              pixels.data[i*4]=255;pixels.data[i*4+1]=222;pixels.data[i*4+2]=139
            }
          }
          a.putImageData(pixels,0,0)
          paper=[paper]
        }
        // Reduce by powers of two before final display scaling. Otherwise
        // alternating rows on big walls can alias into false wide stripes.
        const dots=d*ratio
        let source=paper[0]
        if(board.index===-1){
          for(let k=1;dots*w/source.width<.7&&source.width>1&&source.height>1;k++){
            if(!paper[k]){
              const next=document.createElement('canvas')
              next.width=Math.ceil(source.width/2);next.height=Math.ceil(source.height/2)
              const down=next.getContext('2d')
              down.imageSmoothingEnabled=true
              down.drawImage(source,0,0,next.width,next.height)
              paper[k]=next
            }
            source=paper[k]
          }
        }
        g.imageSmoothingEnabled=dots<1
        const sx=source.width/w,sy=source.height/h
        g.drawImage(source,board.x*sx,board.y*sy,board.w*sx,board.h*sy,x,y,d*board.w,d*board.h)
        if(current>=0){
          g.strokeStyle='#ffd993';g.lineWidth=1.6
          g.strokeRect(x+(current%w-board.x+.5)*d-5,y+(Math.floor(current/w)-board.y+.5)*d-5,10,10)
        }
        return
      }
      g.textAlign='center';g.textBaseline='middle';g.font='bold '+Math.min(24,Math.max(4,d*.48))+'px Arial'
      for(let r=startY;r<endY;r++)for(let c=startX;c<endX;c++){
        const xx=x+c*d,yy=y+r*d
        const i=(board.y+r)*w+c+board.x,code=cod(i)
        if(!code){
          g.fillStyle=(r+c)%2?'#263948':'#304453';g.fillRect(xx,yy,d-.45,d-.45)
          if(d>=12){g.fillStyle='#b2c7d390';g.fillRect(xx+d/2-1,yy+d/2-1,2,2)}
          continue
        }
        const hex=colors.get(code),on=matches(i)
        g.globalAlpha=on?task.mask[i]?.42:1:.12
        g.fillStyle=hex;g.fillRect(xx,yy,d-.5,d-.5)
        if(on){
          g.fillStyle=labelInk(hex);g.fillText(code,xx+d*.5,yy+d*.54,d*.91)
          if(mode!=='按区'){
            g.strokeStyle='#ffe5aa';g.lineWidth=d>14?1.5:1.15
            g.strokeRect(xx+.45,yy+.45,d-1.3,d-1.3)
          }
        }
        g.globalAlpha=1
        if(task.mask[i]&&on){g.fillStyle='#64ffb9';g.fillRect(xx,yy,d*.26,d*.26)}
        if(group.has(i)||current===i){
          g.strokeStyle='#fff';g.lineWidth=Math.min(3,d/6);g.strokeRect(xx+1,yy+1,d-2,d-2)
          g.strokeStyle=i===current?'#ed2814':'#ec982a';g.lineWidth=Math.min(1.7,d/8);g.strokeRect(xx+1,yy+1,d-2,d-2)
        }
      }
      if(d>=6){
        g.lineWidth=1.1
        for(const vertical of [true,false]){
          const off=vertical?board.x:board.y,limit=vertical?endX:endY
          for(let j=vertical?startX:startY;j<limit;j++){
            if(!j||(j+off)%5)continue
            g.strokeStyle=(j+off)%10?'#c2d8e63b':'#f4dcaa85'
            g.beginPath()
            if(vertical){g.moveTo(x+j*d,y);g.lineTo(x+j*d,y+board.h*d)}
            else{g.moveTo(x,y+j*d);g.lineTo(x+board.w*d,y+j*d)}
            g.stroke()
          }
        }
      }
    }
    async function record(command,operation='write'){
      if(recall||!command||!command.indices.length||busy)return
      const {indices}=command
      const done=operation==='undo'?1-command.done:command.done
      if(indices.some(i=>!cod(i)||task.mask[i]===done))return
      const mask=task.mask.slice()
      for(const i of indices)mask[i]=done
      const cursor=operation==='undo'?indices[0]:ready.find(i=>!mask[i]&&i>current)??ready.find(i=>!mask[i])??current
      const stamp=seq
      const trigger=document.activeElement
      busy=true;body.inert=true
      try{
        const saved=await saveTask(id,{version:task.version,mask,done:task.done+(done?1:-1)*indices.length,
          board:board.index,mode,value:target,cursor,method,layout:plan.setting})
        if(stamp!==seq)return
        task=saved
        if(operation==='undo'){undo.pop();redo.push(command)}
        else{if(operation==='redo')redo.pop();else redo=[];undo.push(command);if(undo.length>80)undo.shift()}
        current=cursor
        configure();remember()
        tell('已保存到本机 · '+(operation==='undo'?'撤销':done?'完成':'取消')+' '+indices.length+' 颗'+(!ready.length?' · 本组已拼完':''))
      }catch(e){error(e)}finally{
        busy=false;body.inert=false
        if(room.open&&document.activeElement===document.body){
          const target=body.contains(trigger)&&!trigger.disabled?trigger:$('Mark')
          target?.focus({preventScroll:true})
        }
      }
    }
    $('Mark').onclick=()=>record(task.mask[current]?{indices:[current],done:0}:{indices:run(),done:1})
    $('Batch').onclick=()=>{
      const affected=ready.slice()
      confirmStep('标记 '+affected.length+' 颗已拼？',(board.index===-1?'整张图纸':'底板 '+board.id)+' · '+(mode==='按区'?'全部剩余色号':mode==='按行'?'第 '+(+target+1)+' 行':target)+'。不扣库存，可整组撤销。',()=>record({indices:affected,done:1}))
    }
    $('Undo').onclick=()=>record(undo.at(-1),'undo')
    $('Redo').onclick=()=>record(redo.at(-1),'redo')
    $('Prev').onclick=()=>step(-1);$('Next').onclick=()=>step(1)
    $('Focus').onclick=()=>focus(true)
    $('Board').onchange=()=>goTo(plan.at(+$('Board').value))
    $('Whole').onclick=()=>goTo(plan.at(-1))
    $('PrevBoard').onclick=()=>goTo(plan.at(board.index-1))
    $('NextBoard').onclick=()=>goTo(plan.at(board.index+1))
    $('Target').onchange=()=>{target=$('Target').value;current=-1;configure()}
    for(const label of modes){
      const b=node('button',label==='按区'?'看全色':label,$('Modes'))
      b.dataset.mode=label
      b.onclick=()=>{
        mode=label;target=mode==='按行'?String(Math.floor(current/w)):cod(current);configure()
      }
    }
    kind.value=method
    kind.onchange=()=>{method=kind.value;update()}
    $('ReadOnly').onclick=()=>{
      recall=!recall;update()
      tell(recall?'只看图 · 标记已锁定，点色号找位置。':'可以记录进度了。点格只查看，标记才计入进度。')
    }
    function shortcut(e){
      if(busy||drawer.open||approve.open||$('AtlasSheet').open||e.target.matches('input,select')||e.isComposing||e.altKey)return
      const id=e.ctrlKey||e.metaKey
        ?({KeyZ:e.shiftKey?'Redo':'Undo',KeyY:'Redo'})[e.code]
        :({ArrowLeft:'Prev',ArrowRight:'Next',' ':'Mark',z:'Undo'})[e.key]
      if(id&&(!recall||id==='Prev'||id==='Next')){e.preventDefault();if(!e.repeat)$(id).click()}
    }
    roomShortcut=shortcut
    room.addEventListener('keydown',shortcut)
    dispose=()=>{window.removeEventListener('pagehide',remember);remember();clock.close();roomShortcut=null;compact.removeEventListener('change',boards);view?.close();room.removeEventListener('keydown',shortcut)}
    goTo(board,false)
    tell(recall?'点色号高亮，格点底不用拼。点「记进度」可标记。':'点色号高亮，再点恢复全色。格点底不用拼。')
  }
  return {
    async show(from,item){
      if(room.open)return
      origin=from;room.showModal();hub()
      try{
        if(item?.normal){
          const stamp=seq
          tell('正在打开原始图纸…')
          if(!/^\.\/books\/\d{3}-normal\.png$/.test(item.normal))throw Error('图纸地址不匹配')
          const response=await window.pdsOriginal(item.normal)
          if(!response.ok)throw Error('无法打开这份图纸')
          const blob=await response.blob()
          if(seq===stamp)await receive(new File([blob],item.name+'.png',{type:'image/png'}),false,item.size)
        }else if(item?.rows)inspect(validateGrid(item,table))
      }catch(e){error(e)}
    },
    get active(){return room.open},
    get saving(){return busy},
    hide(){if(room.open)close()}
  }
}
