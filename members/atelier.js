import {profiles} from './profile.js?space1'

const doc=s=>document.querySelector(s)
const paths={
  menu:'M3 4h18v16H3zM10 4v16M6 8h1m-1 4h1',
  home:'M3 11 12 3l9 8m-16-1v11h5v-7h4v7h5V10',
  gallery:'M3 4h18v16H3zM3 17l5-6 4 4 3-3 6 6M15 8h1',
  make:'M3 21l5-1L21 7l-4-4L4 16zM13 7l4 4M4 16l4 4',
  bench:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  profile:'M7 8a5 5 0 1 0 10 0 5 5 0 0 0-10 0M3 21a9 7 0 0 1 18 0',
  upload:'M3 14v6h18v-6M12 15V3M6 9l6-6 6 6',
  history:'M4 10a8.5 8.5 0 1 1 1.5 7M4 4v6h6M12 7v6l4 2',
  heart:'M12 21 4.3 13.2C-2 6.7 6.4 0 12 6.1 17.6 0 26 6.7 19.7 13.2Z',
  admin:'M12 3l8 3v6c0 5-5 8-8 9-3-1-8-4-8-9V6zM8 12l3 3 5-6',
  refine:'M4 7h5m4 0h7M4 17h9m4 0h3M9 4v6m8 4v6',
  close:'M6 6l12 12M6 18 18 6'
}
function icon(key){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
  svg.setAttribute('class','pds-line')
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',paths[key]);svg.append(path)
  return svg
}
const byKey=w=>'book-'+w.normal.slice(8,11)
function filters(el){
  const panel=el('details',doc('#gallery'),null,'pds-filter')
  doc('#seriesNav').after(panel)
  const summary=el('summary',panel)
  summary.append(icon('refine'))
  const title=el('b',summary,'筛选馆藏'),info=el('span',summary)
  const box=el('div',panel,null,'pds-options')
  const fields={}
  function field(name,label,values){
    const wrap=el('label',box,label)
    const select=el('select',wrap)
    select.name=name
    for(const [i,text] of values.entries())select.add(new Option(text,i||''))
    fields[name]=select
    select.onchange=rerender
  }
  field('size','长边格数',['全部尺寸','52 格以内','53 – 78 格','79 – 104 格','105 格以上','尺寸未知'])
  field('shape','构图',['全部构图','正方形','横版','竖版','尺寸未知'])
  field('colors','色数',['不限色数','1 – 10 色','11 – 20 色','21 – 40 色','41 色以上','色数未知'])
  field('beads','实际颗数',['不限颗数','2,704 颗以内','2,705 – 5,408 颗','5,409 – 10,816 颗','10,817 颗以上','颗数未知'])
  field('blank','留空',['全部底色','有留空','满底','留空未知'])
  field('file','文件',['全部图纸','有镜像','有清单','三份齐全'])
  field('order','排列',['馆藏顺序','颗数从少到多','色数从少到多','尺寸从小到大'])
  const clear=el('button',box,'清除筛选')
  clear.type='button'
  const query=doc('#query'),category=doc('#filter')
  function rerender(){
    const chosen=Object.values(fields).filter(f=>f.value)
    title.textContent=chosen.length?'筛选 · '+chosen.length:'筛选馆藏'
    info.textContent=chosen.length?chosen.map(f=>f.selectedOptions[0].textContent).join('  /  '):'尺寸、色数、颗数、留空与文件'
    query.dispatchEvent(new Event('input'))
  }
  clear.onclick=()=>{
    for(const f of Object.values(fields))f.value=''
    category.value='';query.value='';rerender()
  }
  info.textContent='尺寸、色数、颗数、留空与文件'
  const band=(v,bounds)=>v==null?bounds.length+2:bounds.filter(k=>v>k).length+1
  const dims=w=>/^\d+x\d+$/.test(w.size)?w.size.split('x').map(Number):[]
  return works=>{
    const match=(key,value)=>!fields[key].value||+fields[key].value===value
    const list=works.filter(w=>{
      const [x,y]=dims(w),m=w.metrics
      return match('size',band(x?Math.max(x,y):null,[52,78,104]))&&match('shape',!x?4:x===y?1:x>y?2:3)
        &&match('colors',band(m?.colors,[10,20,40]))&&match('beads',band(m?.beads,[2704,5408,10816]))
        &&match('blank',m?.blank==null?3:m.blank?1:2)&&[true,!!w.mirror,!!w.list,!!w.mirror&&!!w.list][+fields.file.value]
    })
    const order=+fields.order.value
    const metric=w=>{
      const [x,y]=dims(w)
      if(order===3)return x&&y?x*y:Infinity
      return w.metrics?.[order===1?'beads':'colors']??Infinity
    }
    return order?list.sort((a,b)=>metric(a)-metric(b)):list
  }
}
function setupStudio(el){
  const desk=doc('#maker')
  if(!desk||desk.querySelector('#pds-focus'))return
  const view=desk.querySelector('.mk-view')
  const toggle=el('button',view,null)
  toggle.id='pds-focus';toggle.type='button'
  const set=on=>{
    desk.classList.toggle('pds-focus',on)
    toggle.textContent=on?'展开工具':'专注画布'
    toggle.setAttribute('aria-pressed',String(on))
    try{localStorage.setItem('pds:studio:focus',on?'1':'0')}catch{}
  }
  let initial=false
  try{initial=localStorage.getItem('pds:studio:focus')==='1'}catch{}
  set(initial)
  toggle.onclick=()=>set(!desk.classList.contains('pds-focus'))
  desk.addEventListener('click',e=>{
    if(!desk.classList.contains('pds-focus'))return
    const b=e.target.closest('button')
    if(!b)return
    if(b.matches('#mk-collapse,#mk-ink,#mk-import,#mk-demo,#mk-open,#mk-new,#mk-trim,#mk-trace,.commandLine [role=tab],#searchAction')
       ||b.matches('.bandTools button:not([data-tool],#mk-undo,#mk-redo,#mk-relief)'))set(false)
  },true)
}
export function integrate(ctx){
  const {el,run,api,panel,gate,current,dashboard,protectedRoute}=ctx
  const profile=profiles(ctx)
  const drawer=el('dialog',document.body)
  drawer.id='pds-drawer';drawer.setAttribute('aria-label','网站导航')
  const toggle=el('button',doc('#siteHead .wrap'))
  toggle.id='pds-menu';toggle.setAttribute('aria-label','展开侧边栏')
  toggle.setAttribute('aria-controls',drawer.id)
  toggle.setAttribute('aria-expanded','false')
  toggle.append(icon('menu'))
  doc('#siteHead .wrap').prepend(toggle)
  const head=el('div',drawer,null,'pds-drawer-head')
  head.append(doc('.siteName').cloneNode(true))
  head.querySelector('a').onclick=()=>drawer.close()
  const close=el('button',head)
  close.append(icon('close'));close.setAttribute('aria-label','收起侧边栏')
  close.onclick=()=>drawer.close()
  const links=el('div',drawer,null,'pds-links')
  const go=(name,key,fn)=>{
    const b=el('button',links)
    b.setAttribute('aria-label',name)
    b.append(icon(key))
    el('span',b,name)
    b.onclick=()=>{if(drawer.open)drawer.close();fn()}
    b.dataset.page=key
    return b
  }
  const member=fn=>run(()=>current()?.user?fn():gate(fn))
  go('首页','home',()=>{location.hash='home';window.scrollTo(0,0)})
  go('图纸馆','gallery',()=>{location.hash='gallery';window.scrollTo(0,0)})
  go('制图室','make',()=>doc('#go').click())
  go('拼豆台','bench',()=>doc('#openBench').click())
  el('small',links,'我的空间')
  for(const [i,[label,key]] of [['个人主页','profile'],['我的投稿','upload'],['领取记录','history'],['我的收藏','heart']].entries())
    go(label,key,()=>member(()=>profile.home(i)))
  const manage=go('站主管理','admin',()=>member(()=>dashboard('pending')))
  const foot=el('button',drawer,null,'pds-user')
  foot.onclick=()=>{drawer.close();ctx.btn.click()}
  // A single set of links moves between a non-modal desktop rail and the phone dialog.
  const wide=matchMedia('(min-width: 960px)')
  const rail=document.createElement('nav')
  rail.setAttribute('aria-label','网站导航')
  const storageKey='pds:navigation:compact'
  let compact=false
  try{compact=localStorage.getItem(storageKey)==='1'}catch{}
  function syncMenu(){
    const expanded=wide.matches?!compact:drawer.open
    const label=expanded?'收起侧边栏':'展开侧边栏'
    toggle.setAttribute('aria-expanded',String(expanded))
    toggle.setAttribute('aria-label',label)
    toggle.title=label
    if(wide.matches)document.body.dataset.rail=compact?'compact':'wide'
    else delete document.body.dataset.rail
    for(const b of links.querySelectorAll('[data-page]')){
      if(wide.matches&&compact)b.title=b.getAttribute('aria-label')
      else b.removeAttribute('title')
    }
  }
  function syncAccount(){
    const c=current()
    manage.hidden=!c?.admin
    foot.textContent=c?.user?'我的账号　↗':'登录 / 注册　↗'
  }
  function syncScene(){
    for(const b of links.querySelectorAll('[data-page]')){
      const selected=b.dataset.page===document.body.dataset.scene
      b.classList.toggle('chosen',selected)
      if(selected)b.setAttribute('aria-current','page')
      else b.removeAttribute('aria-current')
    }
  }
  function dock(){
    const wasOpen=drawer.open
    if(wasOpen)drawer.close()
    if(wide.matches){
      drawer.removeAttribute('id')
      rail.id='pds-drawer'
      rail.append(head,links)
      head.append(toggle)
      document.body.prepend(rail)
    }else{
      rail.remove()
      rail.removeAttribute('id')
      drawer.id='pds-drawer'
      drawer.prepend(head,links)
      doc('#siteHead .wrap').prepend(toggle)
    }
    close.hidden=wide.matches
    syncMenu();syncAccount();syncScene()
    if(wasOpen)toggle.focus({preventScroll:true})
  }
  drawer.onclick=e=>{if(e.clientX>drawer.getBoundingClientRect().right)drawer.close()}
  drawer.onclose=syncMenu
  toggle.onclick=()=>{
    if(wide.matches){
      compact=!compact
      try{localStorage.setItem(storageKey,compact?'1':'0')}catch{}
    }else{
      syncAccount();syncScene()
      drawer.showModal()
    }
    syncMenu()
  }
  dock()
  wide.addEventListener('change',dock)
  new MutationObserver(syncScene).observe(document.body,{attributes:true,attributeFilter:['data-scene']})
  const filter=filters(el)
  function reflect(){
    syncAccount()
    const saved=new Set(current()?.favorites||[])
    for(const b of document.querySelectorAll('.pds-save')){
      const yes=saved.has(b.dataset.id)
      b.setAttribute('aria-pressed',String(yes))
      b.title=yes?'取消收藏':'加入收藏'
      b.setAttribute('aria-label',b.title+' · '+b.dataset.name)
    }
  }
  function favorite(root,key,title){
    const b=el('button',root,null,'pds-save')
    b.type='button'
    b.dataset.id=key;b.dataset.name=title;b.append(icon('heart'))
    const yes=current()?.favorites?.includes(key)||false
    b.setAttribute('aria-pressed',String(yes))
    b.title=yes?'取消收藏':'加入收藏';b.setAttribute('aria-label',b.title+' · '+title)
    b.onclick=()=>member(async()=>{
      const active=!current().favorites?.includes(key)
      const data=await api('favorite',{id:key,active})
      current().favorites=data.favorites;reflect()
      if(panel.open)panel.close()
      toast(active?'已加入我的收藏':'已取消收藏')
    })
  }
  function decorate(card,w){
    card.classList.add('pds-card')
    const m=w.metrics,label=el('div',card,null,'pds-metrics')
    const lines=[m?.colors==null?'色数未知':m.colors+' 色',m?.beads==null?'颗数未知':m.beads.toLocaleString('zh-CN')+' 颗',m?.blank==null?'留空未知':m.blank?'有留空':'满底']
    label.textContent=lines.join(' · ')
    if(m?.reconstructed)el('small',label,' · 复核还原')
    card.querySelector('.links').before(label)
    favorite(card,byKey(w),w.name)
  }
  const status=el('div',document.body,null,'pds-toast')
  status.setAttribute('role','status')
  let clock
  function toast(text){
    clearTimeout(clock)
    status.textContent=text
    clock=setTimeout(()=>{status.textContent=''},3200)
  }
  const allowTool=hash=>{
    if(current()?.user)return true
    if(!panel.open)gate(()=>{panel.close();location.hash=hash})
    return false
  }
  // History navigation can skip link clicks. A previous tab state cannot grant a fresh session.
  let navigation=0
  async function routeFromHistory(route){
    const id=++navigation,hash=location.hash
    if(!['#make','#bench'].includes(hash)||!current()?.user)return route()
    let daily
    try{daily=await api('daily')}catch{}
    if(id!==navigation||location.hash!==hash)return
    if(daily)ctx.showBalance(daily)
    if(!daily||daily.player&&daily.player!==current()?.user?.id){
      history.replaceState(null,'','#gallery')
      toast('暂时无法核实登录，请重新打开工具。')
    }else if(!daily.player)protectedRoute()
    route()
  }
  window.pdsShelf={filter,decorate,allowTool,routeFromHistory,allowRoute:()=>!protectedRoute(),studio:()=>setupStudio(el)}
  return {profile,reflect,favorite,toast}
}
