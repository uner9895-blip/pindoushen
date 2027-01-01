import {lightTable} from './light-table.js'
import {valley} from './valley.js?plum1'
import {plum} from './plum.js'
import {exhibit} from './exhibition.js?ink1'
import {ribbon} from './ribbon.js?g6'
import {setupCoach} from './coach.js?g6'
import {createDesk} from './creator.js?g6'
import {describeDrawing} from './delivery.js'
import {paint} from './paint.js?g4'

const $=sel=>document.querySelector(sel)
const homeTitle=document.body.dataset.edition==='snow'?'驯雪 · 拼豆神':'拼豆神 · 万象入格'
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
let desk,opening,entry,returning=false,wasMaking=false
let workshop,activeStudio,readyWorkshop,deskPending,benchEntry,leavingBench=false
async function colorTable(){
  const table=await json('./swatches.json')
  const bytes=table.colors.map(c=>[c.code,c.previewHEX,c.membership].join(',')+'\n').join('')
  const sha=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes))
  if(Array.from(new Uint8Array(sha),n=>n.toString(16).padStart(2,'0')).join('')!==table.fingerprint)throw Error('色库校验失败')
  return table
}
function enterBench(item,restore){
  if(!window.pdsShelf.allowTool('#bench'))return
  if(!location.hash.startsWith('#bench')){
    const id=performance.now()
    benchEntry={id,title:document.title,y:scrollY,from:location.hash||'#home',item,restore}
    history.pushState({bench:id},'','#bench')
  }
  route()
}
function leaveBench(){
  if(location.hash!=='#bench'||leavingBench)return
  // Shared #bench links have no previous page. The room is already closed
  // when this callback runs, but its pending image must still be delivered.
  leavingBench=true
  if(benchEntry&&history.state?.bench===benchEntry.id){
    history.back()
  }else{history.replaceState(null,'','#home');route()}
}
async function displayBench(){
  if(workshop?.active)return
  try{
    readyWorkshop??=Promise.all([import('./assembly.js?shelf4'),colorTable()]).then(([mod,table])=>mod.assembly(table,{
      exit:leaveBench,photo(file){deskPending=file}
    }))
    workshop=await readyWorkshop
    if(location.hash!=='#bench'||workshop.active)return
    if(deskPending){deskPending=null}
    const item=benchEntry?.id===history.state?.bench?benchEntry?.item:null
    document.title='拼豆台 · 拼豆神'
    await workshop.show(benchEntry?.from,item)
  }catch(e){readyWorkshop=null;$('#notice').textContent='拼豆台未能打开，请刷新后再试。'+e.message}
}
function insertPhoto(){
  if(!deskPending||!activeStudio)return
  const file=deskPending;deskPending=null
  activeStudio.importPhoto(file).catch(e=>activeStudio.inform(e.message))
}
document.querySelector('#openBench').onclick=e=>{
  if(e.button||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
  e.preventDefault();enterBench()
}
// Keep only a pointer to our own in-tab history entry. Shared links have no safe previous page.
function enter(){
  if(!window.pdsShelf.allowTool('#make'))return
  if(location.hash!=='#make'){
    entry={from:location.hash==='#gallery'?'gallery':'home',y:scrollY,id:performance.now()}
    history.pushState({studio:entry.id},'','#make')
  }
  route()
}
function leave(target){
  if(location.hash!=='#make'||returning||$('#mk-return')?.disabled)return
  const from=history.state?.studio===entry?.id?entry:null
  const to=target||from?.from||'home'
  if(from&&to===from.from){
    returning=true
    history.back()
  }else{
    history.replaceState(null,'','#'+to)
    route()
  }
}
let routedClosures=0
function route(){
  if(!window.pdsShelf.allowRoute())return
  returning=false
  if(location.hash==='#bench'){displayBench();return}
  if(workshop?.saving){history.pushState({bench:benchEntry?.id},'','#bench');return}
  if(workshop?.active||leavingBench){
    leavingBench=false
    workshop?.hide()
    if(benchEntry&&location.hash===benchEntry.from||benchEntry?.from==='#home'&&!location.hash){
      window.scrollTo(0,benchEntry.y);document.title=benchEntry.title
      if(deskPending){if(location.hash!=='#make'){enter();return}insertPhoto()}
      else benchEntry.restore?.()
      return
    }
    if(deskPending){enter();return}
  }
  if(location.hash==='#make'){
    wasMaking=true
    if(!desk)open()
    else if(!$('#maker').open)desk.open()
    if(desk)insertPhoto()
    return
  }
  const home=location.hash!=='#gallery',scene=home?'home':'gallery'
  const maker=$('#maker')
  const wasOpen=maker?.open
  if(wasOpen){
    if($('#mk-return').disabled){history.replaceState(null,'','#make');return}
    for(const dialog of maker.querySelectorAll('dialog[open]'))dialog.close()
    routedClosures++
    maker.close()
  }
  document.body.dataset.scene=scene
  $('#valley').hidden=!home
  if(!home)$('#siteHead').classList.remove('passage','browsing')
  $('#galleryTitle').textContent=home?'精选图纸':'图纸馆'
  for(const a of document.querySelectorAll('#siteHead nav a'))a.setAttribute('aria-current',a.hash==='#'+scene?'page':'false')
  document.title=home?homeTitle:'图纸馆 · 拼豆神'
  const y=wasMaking&&entry?.from===scene?entry.y:0
  wasMaking=false
  gallery().then(()=>{if(location.hash!=='#make'&&document.body.dataset.scene===scene)window.scrollTo(0,y)})
}
function open(){
  if(opening)return
  opening=true
  $('#notice').textContent='正在准备画布…'
  Promise.all([colorTable(),fetch('./creator.html?g4').then(r=>{if(!r.ok)throw Error();return r.text()})]).then(async([table,html])=>{
    desk=await createDesk({...table,html,publicSite:true,studio:spec=>{
      activeStudio=spec
      ribbon(spec,leave,item=>enterBench(item))
    },watermark:mark},printing(table))
    $('#mk-back').onclick=()=>leave('gallery')
    setupCoach(table.colors)
    window.pdsShelf.studio()
    $('#maker').addEventListener('close',()=>{
      if(routedClosures){routedClosures--;return}
      if($('#maker').open)return
      if(location.hash==='#make')leave()
      else document.title=location.hash==='#gallery'?'图纸馆 · 拼豆神':homeTitle
    })
    $('#notice').textContent=''
    route()
  }).catch(()=>{$('#notice').textContent='画布资源未完整载入，请检查网络后点「开始制图」重试。'}).finally(()=>{opening=false})
}
let works=[],covers={}
const archive=exhibit()
function ballSeries(root,members){
  const card=document.createElement('button')
  card.type='button';card.className='collectionCard'
  card.innerHTML='<span class="albumCovers"></span><strong>精灵球合集</strong><small></small>'
  for(const i of [0,1,2,3]){
    if(!members[i])break
    const img=document.createElement('img')
    img.src=members[i].thumb;img.alt='';img.loading='lazy'
    card.firstChild.append(img)
  }
  card.lastChild.textContent=members.length+' 款 · 选择款式  ↗'
  const modal=document.createElement('dialog')
  modal.className='album';modal.setAttribute('aria-label','精灵球合集')
  modal.innerHTML='<div class="albumHead"><strong>精灵球合集</strong><input aria-label="查找球款" type="search" placeholder="查找球款"><button type="button">返回</button></div><div class="albumList"></div><p hidden>未找到这一款</p>'
  const input=modal.querySelector('input'),grid=modal.querySelector('.albumList')
  input.oninput=()=>{
    let n=0
    for(const item of grid.children){
      item.hidden=!item.querySelector('h2').textContent.includes(input.value.trim())
      if(!item.hidden)n++
    }
    modal.querySelector('p').hidden=!!n
  }
  modal.querySelector('button').onclick=()=>modal.close()
  card.onclick=()=>{modal.showModal();modal.scrollTop=0;modal.querySelector('button').focus({preventScroll:true})}
  root.append(card,modal)
  return grid
}
function renderList(){
  const text=$('#query').value.trim().toLowerCase().replace(/[×X]/g,'x')
  const front=document.body.dataset.scene==='home'
  const list=front?['驯雪','一伞听雨','失语','圣冕·男版'].map(name=>works.find(w=>w.name===name)).filter(Boolean).concat(works).filter((w,i,all)=>all.indexOf(w)===i).slice(0,4):window.pdsShelf.filter(works).filter(w=>(w.name+w.size+w.series+(w.series==='迷你立体球'?'精灵球合集':'')).toLowerCase().includes(text)&&(!$('#filter').value||$('#filter').value===w.series))
  $('#total').textContent=works.length?list.length+' 件':''
  archive.sync()
  const root=$('#shelf')
  root.replaceChildren()
  const balls=front?[]:list.filter(w=>w.series==='迷你立体球')
  let album
  for(const w of list){
    const card=$('#entry').content.firstElementChild.cloneNode(true)
    const q=s=>card.querySelector(s)
    q('h2').textContent=w.name+(w.normal?'':' · 仅色表')
    q('small').textContent=w.size.includes('x')?w.size.replace('x',' × ')+' 格':w.size
    const cover=q('img'),plate=covers[w.normal]
    if(plate){card.classList.add('plate');cover.onerror=()=>{cover.onerror=null;card.classList.remove('plate');cover.src=w.thumb}}
    cover.src=plate||w.thumb;cover.alt=w.name+(w.normal?'，查看色号总图':'，查看色号清单')
    q('.peek').href=w.normal||w.mirror||w.list
    if(plate){
      const [wCells,hCells]=w.size.split('x').map(Number)
      q('.peek').dataset.columns=wCells
      q('.peek').dataset.rows=hCells
    }
    for(const [k,label] of [['normal','正向总图'],['mirror','镜像总图'],['list','色号清单']]){
      if(!w[k])continue
      const a=document.createElement('a')
      a.href=w[k];a.download=w.name+'_'+w.size+'_'+label+'.png'
      a.setAttribute('aria-label',label)
      const compact=document.createElement('span')
      compact.textContent={normal:'正向',mirror:'镜像',list:'清单'}[k]
      const full=document.createElement('span')
      full.textContent=label
      a.replaceChildren(full,compact)
      q('.links').append(a)
    }
    if(w.normal){
      const read=document.createElement('button')
      read.type='button';read.className='toBench';read.textContent='去拼豆'
      read.setAttribute('aria-label','在拼豆台查看'+w.name)
      read.onclick=()=>{
        const album=card.closest('dialog'),top=album?.scrollTop
        album?.close()
        enterBench(w,()=>{
          if(!card.isConnected)return
          if(album&&!album.open){album.showModal();album.scrollTop=top}
          read.focus({preventScroll:true})
        })
      }
      q('.links').append(read)
    }
    window.pdsShelf.decorate(card,w)
    if(balls.length>1&&w.series==='迷你立体球'){
      album??=ballSeries(root,balls)
      album.append(card)
    }else root.append(card)
  }
  if(!list.length)root.textContent=works.length?'没找到这件作品，请换个关键词。':'图纸整理中'
}
async function gallery(){
  if(!works.length)try{
    ;[works,covers]=await Promise.all([json('./catalog.json?shelf4'),json('./exhibition.json?shelf4').catch(()=>({}))])
    for(const f of new Set(works.map(w=>w.series)))$('#filter').add(new Option(f,f))
    const featured=works.find(w=>w.name==='驯雪'&&w.size==='104x104'&&covers[w.normal])
    if(featured){
      for(const link of document.querySelectorAll('[data-snow]')){
        const k=link.dataset.snow
        if(!featured[k])continue
        link.href=featured[k];link.download=featured.name+'_'+featured.size+'_'+{normal:'正向总图',mirror:'镜像总图',list:'色号清单'}[k]+'.png'
        link.hidden=false
      }
    }
    if(!featured&&document.body.dataset.edition==='snow')throw Error('精选作品信息不符')
    archive.fill(featured||works.find(w=>covers[w.normal])||works.find(w=>w.normal),covers)
  }catch{$('#shelf').textContent='图纸馆加载失败，请刷新重试。';return}
  renderList()
}
$('#go').onclick=enter
$('.river-actions a[href="#make"]').onclick=e=>{
  if(e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
  e.preventDefault();enter()
}
$('#query').oninput=$('#filter').onchange=renderList
window.addEventListener('hashchange',()=>window.pdsShelf.routeFromHistory(route))
plum()
valley()
lightTable($('#shelf'))
route()
