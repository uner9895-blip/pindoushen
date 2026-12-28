import {books,keep,keyFor,openSaved,saved,fileUnder,readTask,saveTask,balance,recent,adjust} from './local-books.js?g6'
import {divide} from './printing.js?g6'
import {labelInk} from './model.js?g6'

function el(tag,text,where,cls=''){
  const node=document.createElement(tag)
  if(text!==undefined)node.textContent=text
  if(cls)node.className=cls
  where.append(node)
  return node
}
export function thumbnail(rows,colors){
  const c=document.createElement('canvas'),k=Math.min(1,240/Math.max(rows.length,rows[0].length))
  c.width=Math.max(1,Math.round(rows[0].length*k));c.height=Math.max(1,Math.round(rows.length*k))
  const g=c.getContext('2d')
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    const code=rows[Math.floor(y/k)][Math.floor(x/k)]
    if(code){g.fillStyle=colors.get(code);g.fillRect(x,y,1,1)}
  }
  return c.toDataURL('image/png')
}
function usage(rows){
  const map=new Map()
  for(const row of rows)for(const id of row)if(id)map.set(id,(map.get(id)||0)+1)
  return [...map].sort((a,b)=>b[1]-a[1])
}
export function projects({desk,read,palette,loadBook,fingerprint,download},after){
  const colors=new Map(palette.map(c=>[c.code,c.previewHEX]))
  const room=document.createElement('dialog')
  room.id='workShelf';room.className='studioLab';room.setAttribute('aria-label','本机作品与拼豆')
  room.innerHTML=`<header><strong></strong><span>仅保存在这台设备的当前浏览器</span><button id="bookClose">返回制图</button></header>
    <output id="bookStatus" role="status"></output><div id="bookBody"></div>`
  desk.append(room)
  const body=room.querySelector('#bookBody'),note=room.querySelector('output')
  let session=0,busy=false
  function title(label){room.querySelector('strong').textContent=label;note.textContent='';body.replaceChildren();room.scrollTop=0}
  function safe(fn){
    return async()=>{
      if(busy)return
      const seq=session
      busy=true;body.inert=true
      try{await fn()}
      catch(e){
        if(seq===session)note.textContent=e.name==='QuotaExceededError'?'本机空间不足，未保存。请先下载草稿。':e.message
      }finally{busy=false;body.inert=false}
    }
  }
  room.querySelector('#bookClose').onclick=()=>{if(!busy)room.close()}
  room.oncancel=e=>{if(busy)e.preventDefault()}
  room.onclose=()=>{session++;body.replaceChildren()}
  function button(parent,text,fn,cls){
    const b=el('button',text,parent,cls)
    b.onclick=safe(fn)
    return b
  }
  function start(fn){
    return safe(async()=>{
      if(!room.open)room.showModal()
      await fn()
    })
  }
  const bar=(where=body)=>el('div',undefined,where,'labBar')
  const info=(grid)=>grid.name+' · '+grid.rows[0].length+' × '+grid.rows.length+' 格'
  function project(){
    const data=read()
    if(!data)throw Error('请等待当前配色结束')
    const {name,rows,reference}=data
    return {name,rows,reference}
  }
  const folderLabel=v=>v.trim()||'未分类'
  async function archive(grid,assist=false){
    title(assist?'辅助拼豆':'存入作品集')
    const id=await keyFor(grid),old=await saved(id)
    if(old&&assist)return guide(old,grid)
    const used=usage(grid.rows),sum=used.reduce((s,v)=>s+v[1],0)
    if(!sum)throw Error('这是空画布，请先画几颗豆。')
    const layout=el('div',undefined,body,'labLayout')
    const preview=el('img',undefined,layout,'shelfThumb')
    preview.src=thumbnail(grid.rows,colors);preview.alt=grid.name
    const detail=el('section',undefined,layout)
    el('h3',info(grid),detail)
    el('p',sum.toLocaleString('zh-CN')+' 颗 · '+used.length+' 色',detail)
    el('p',old?'同名、同图的版本已保存。修改分类会保留原进度。':'保存色号和空位，不保存原照片。图纸变化时另存一版，原图和原进度保留。',detail)
    const label=el('label','分类',detail),folder=el('input',undefined,label)
    folder.maxLength=20;folder.placeholder='例如  花卉、拼豆墙';folder.value=old?.folder||''
    const line=bar(detail)
    button(line,assist?'保存并开始':old?'更新分类':'保存到本机',async()=>{
      const folderName=folderLabel(folder.value)
      if(old)await fileUnder(id,folderName)
      const meta=old||await keep(grid,folderName,preview.src,sum)
      if(assist)return guide(meta,grid)
      await shelf();note.textContent='已保存在本机作品集。重要作品请另外下载草稿备份。'
    },'primary')
    button(line,'查看作品集',shelf)
    el('p','换浏览器、清除网站数据或退出无痕窗口可能丢失本机记录。',detail)
  }
  async function shelf(){
    title('我的作品集')
    const items=(await books()).sort((a,b)=>b.savedAt-a.savedAt)
    const line=bar(),input=el('input',undefined,line),folder=el('select',undefined,line)
    input.type='search';input.placeholder='按作品名查找'
    folder.setAttribute('aria-label','筛选分类')
    folder.append(new Option('全部分类',''),...[...new Set(items.map(x=>x.folder))].map(v=>new Option(v,v)))
    button(line,'存入当前图纸',()=>archive(project()),'primary')
    const view=el('div',undefined,body,'shelfList')
    const render=()=>{
      view.replaceChildren()
      for(const meta of items){
        if(folder.value&&folder.value!==meta.folder||!meta.name.toLowerCase().includes(input.value.trim().toLowerCase()))continue
        const entry=el('article',undefined,view),img=el('img',undefined,entry,'shelfThumb')
        img.alt=meta.name;img.src=meta.thumb;img.loading='lazy'
        el('b',meta.name,entry)
        el('small',meta.folder+' · '+meta.w+' × '+meta.h+' 格 · 已拼 '+meta.progress+'/'+meta.count,entry)
        el('small',new Date(meta.savedAt).toLocaleString('zh-CN',{hour12:false})+' · '+meta.id.slice(0,6),entry)
        const actions=bar(entry)
        button(actions,'继续拼',async()=>guide(meta,await openSaved(meta.id,fingerprint)),'primary')
        button(actions,'编辑副本',async()=>{
          const data=await openSaved(meta.id,fingerprint)
          if(loadBook(data)){room.close();after()}
        })
        button(actions,'备料',async()=>stock(await openSaved(meta.id,fingerprint)))
        button(actions,'分类',async()=>archive(await openSaved(meta.id,fingerprint)))
      }
      if(!view.childElementCount)el('p',items.length?'未找到符合条件的作品。':'还没有本机作品。把正在画的图纸存到这里，就能继续拼。',view)
    }
    note.textContent='共 '+items.length+' 份。原稿与制作进度分开保存。清除浏览器数据前请下载重要草稿。'
    input.oninput=folder.onchange=render;render()
  }
  async function guide(meta,grid){
    title('辅助拼豆')
    let task=await readTask(meta.id,grid),undo=[]
    const {w,h,id}=meta,{rows}=grid
    const [plan]=divide(w,h,'wall')
    const list=usage(rows)
    const frame=el('div',undefined,body,'labLayout'),left=el('div',undefined,frame)
    const stage=el('div',undefined,left,'labStage')
    const canvas=el('canvas',undefined,stage,'taskCanvas')
    const g=canvas.getContext('2d')
    const right=el('section',undefined,frame)
    el('h3',info(grid),right)
    const total=el('b',undefined,right),pos=el('output',undefined,right,'taskPos')
    const controls=bar(right)
    const region=el('select',undefined,controls);region.id='taskTile';region.setAttribute('aria-label','底板')
    region.append(...plan.parts.map(tile=>new Option('底板 '+tile.id,tile.index)))
    const mode=el('select',undefined,controls);mode.id='taskMode';mode.setAttribute('aria-label','辅助方式')
    for(const v of ['按区','按色','按行'])mode.append(new Option(v,v))
    const value=el('select',undefined,controls);value.id='taskTarget';value.setAttribute('aria-label','目标')
    const part=()=>plan.parts[+region.value]
    const fits=(i,j)=>mode.value==='按区'||(mode.value==='按色'?rows[j][i]===value.value:j===+value.value)
    let current=0,eligible=[],targets=[]
    function configure(){
      const p=part()
      value.hidden=mode.value==='按区'
      value.replaceChildren()
      if(mode.value==='按色'){
        const local=usage(rows.slice(p.y,p.y+p.h).map(r=>r.slice(p.x,p.x+p.w)))
        value.append(...local.map(([s,n])=>new Option(s+' · '+n+' 颗',s)))
      }
      if(mode.value==='按行')for(let y=p.y;y<p.y+p.h;y++)value.append(new Option('第 '+(y+1)+' 行',y))
      draw(true)
    }
    async function record(indices,done,reverse=false){
      if(!indices.length)return
      const mask=task.mask.slice()
      let delta=0
      for(const i of indices){
        if(mask[i]===done)continue
        mask[i]=done;delta+=done?1:-1
      }
      if(!delta)return
      const saved=await saveTask(id,{mask,done:task.done+delta,version:task.version,board:region.value,mode:mode.value,value:value.value})
      task=saved
      if(reverse)undo.pop()
      else {undo.push({indices,done});if(undo.length>80)undo.shift()}
      note.textContent='已保存到本机 · '+(reverse?'撤销了整步操作':(done?'本次完成 ':'本次取消 ')+Math.abs(delta)+' 颗')
      draw(!reverse&&!!done)
    }
    const line=bar(right)
    const single=button(line,'标记当前格',()=>record([current],task.mask[current]?0:1),'primary')
    const skip=button(line,'下一格',()=>{
      current=targets.find(i=>i>current)??targets[0];draw(false)
    })
    const batch=button(line,'标记本组',async()=>{
      if(confirm('只标记底板 '+part().id+' 当前高亮的 '+targets.length+' 颗，不扣库存。继续吗？'))await record(targets,1)
    })
    const back=button(line,'撤销',()=>{
      const prev=undo.at(-1)
      if(prev)return record(prev.indices,1-prev.done,true)
    })
    let detail=false
    const second=bar(right)
    const zoom=button(second,'放大看格',()=>{
      detail=!detail
      stage.classList.toggle('taskZoom',detail)
      zoom.textContent=detail?'查看整板':'放大看格'
      draw(false)
    })
    button(second,'查看备料',()=>stock(grid))
    button(second,'作品集',shelf)
    el('p','选一格查看原码和全局坐标。淡色为其他组，打勾为已拼。每次标记都保存进度，不改原图、不自动扣豆。',right)
    function draw(advance){
      const p=part(),size=36
      eligible=[];targets=[]
      for(let j=p.y;j<p.y+p.h;j++)for(let i=p.x;i<p.x+p.w;i++){
        const n=j*w+i
        if(rows[j][i]===null||!fits(i,j))continue
        eligible.push(n)
        if(!task.mask[n])targets.push(n)
      }
      if(advance||!eligible.includes(current))current=targets[0]??eligible[0]??-1
      const code=current<0?null:rows[Math.floor(current/w)][current%w]
      pos.textContent=current<0?'此处没有要拼的豆':code+'   ·   行 '+(1+Math.floor(current/w))+'   列 '+(1+current%w)
      pos.style.backgroundColor=code?colors.get(code):''
      pos.style.color=code?labelInk(colors.get(code)):''
      single.textContent=task.mask[current]?'取消完成':'标记当前格'
      single.disabled=!code;skip.disabled=batch.disabled=!targets.length;back.disabled=!undo.length
      total.textContent='全图已拼 '+task.done+' / '+meta.count+' 颗　当前组剩 '+targets.length+' 颗'
      canvas.width=size*p.w;canvas.height=size*p.h
      g.fillStyle='#f4f3ed';g.fillRect(0,0,canvas.width,canvas.height)
      g.textAlign='center';g.textBaseline='middle';g.font='bold 15px Arial,sans-serif'
      for(let j=0;j<p.h;j++)for(let i=0;i<p.w;i++){
        const x=p.x+i,y=p.y+j,n=y*w+x,c=rows[y][x]
        if(!c)continue
        g.globalAlpha=n===current?1:!fits(x,y)?.13:task.mask[n]?.45:1
        const paint=colors.get(c)
        g.fillStyle=paint;g.fillRect(i*size,j*size,size-1,size-1)
        g.fillStyle=labelInk(paint);g.fillText(task.mask[n]?'✓':c,(i+.5)*size,(j+.5)*size,size-3)
      }
      if(code){
        g.globalAlpha=1
        const x=(current%w-p.x)*size,y=(Math.floor(current/w)-p.y)*size
        for(const [ink,width] of [['white',6],['#cf3824',3]]){
          g.strokeStyle=ink;g.lineWidth=width;g.strokeRect(x+2,y+2,size-4,size-4)
        }
      }
      canvas.style.width=(detail?p.w*size:Math.max(1,Math.min(stage.clientWidth-16,(stage.clientHeight-16)*p.w/p.h)))+'px'
      if(detail&&code){
        stage.scrollLeft=(current%w-p.x+.5)*size-stage.clientWidth/2
        stage.scrollTop=(Math.floor(current/w)-p.y+.5)*size-stage.clientHeight/2
      }
    }
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect(),p=part()
      const x=p.x+Math.floor((e.clientX-r.left)*p.w/r.width),y=p.y+Math.floor((e.clientY-r.top)*p.h/r.height)
      if(x>=p.x+p.w||y>=p.y+p.h||!rows[y]?.[x])return
      if(mode.value==='按色')value.value=rows[y][x]
      if(mode.value==='按行')value.value=y
      current=y*w+x;draw(false)
    }
    region.onchange=mode.onchange=configure;value.onchange=()=>draw(true)
    if(plan.parts[+task.board])region.value=task.board
    if(['按区','按色','按行'].includes(task.mode))mode.value=task.mode
    configure()
    if(task.value&&[...value.options].some(v=>v.value===task.value)){value.value=task.value;draw(true)}
    note.textContent='本机制作进度 · '+list.length+' 色 · '+plan.parts.length+' 块底板'
  }
  async function stock(grid){
    title('我的豆仓')
    let have=await balance(fingerprint)
    const used=new Map(usage(grid.rows))
    const header=bar()
    const input=el('input',undefined,header)
    input.type='search';input.placeholder='搜色号，例如 B9';input.id='beanSearch'
    const filter=el('select',undefined,header);filter.id='beanFilter';filter.setAttribute('aria-label','库存筛选')
    filter.append(...['本图备料','全部 313 色','有缺口','库存未知','基础 221 色','特殊 92 色'].map(v=>new Option(v,v)))
    if(!used.size)filter.selectedIndex=1
    button(header,'下载备料表',()=>{
      const csv=[['色号','色样','全图用量','库存','缺口']]
      for(const [code,n] of used){
        const qty=have.items[code]
        csv.push([code,colors.get(code),n,qty??'未登记',qty==null?'待核对':Math.max(0,n-qty)])
      }
      download(new Blob(['\ufeff'+csv.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'拼豆神_'+grid.name+'_备料表.csv')
    }).disabled=!used.size
    const frame=el('div',undefined,body,'beanLayout')
    const view=el('div',undefined,frame,'beanRows')
    const right=el('section',undefined,frame)
    const selected=el('b',undefined,right,'taskPos')
    const details=el('p',undefined,right)
    const form=bar(right),action=el('select',undefined,form),qty=el('input',undefined,form)
    action.setAttribute('aria-label','记账方式');action.id='beanType'
    action.append(...['盘点','入库','消耗'].map(v=>new Option(v,v)))
    qty.type='number';qty.min=0;qty.step=1;qty.max=999999999;qty.placeholder='颗数';qty.id='beanQty'
    const apply=button(form,'确认记账',async()=>{
      const value=qty.valueAsNumber,prev=have.items[key]
      if(!Number.isSafeInteger(value)||value<0||(!value&&action.value!=='盘点'))throw Error('请输入有效整数颗数')
      if(action.value!=='盘点'&&prev==null)throw Error('该色库存未知，请先盘点。确实没有请填 0。')
      const next=action.value==='盘点'?value:action.value==='入库'?prev+value:prev-value
      if(next<0)throw Error('消耗超过现有库存，请核对颗数')
      const msg=key+' · '+action.value+' · '+(prev??'未知')+' → '+next+' 颗'
      if(!confirm(msg+'，确认记账吗？'))return
      have=await adjust(fingerprint,have,key,next,action.value)
      qty.value='';render();await ledger();note.textContent=msg+'，已保存到本机。'
    },'primary')
    apply.id='beanSave'
    el('p','备料按整幅图统计。未登记不等于 0 颗。这里记录本机 313 色表的库存，制作标记不会扣豆。',right)
    const log=el('div',undefined,right,'beanLog')
    let key
    function show(code){
      if(key!==code){qty.value='';action.value='盘点'}
      key=code
      selected.textContent=code||'请选择一个色号'
      selected.style.background=code?colors.get(code):'';selected.style.color=code?labelInk(colors.get(code)):''
      const n=used.get(code)||0,value=have.items[code]
      details.textContent=code?'全图 '+n+' 颗 · 库存 '+(value??'未知')+' · 缺口 '+(value==null?'待核对':Math.max(0,n-value)):''
      apply.disabled=!code
      view.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false')
      if(code)view.querySelector('[data-code="'+code+'"]')?.setAttribute('aria-pressed','true')
    }
    function render(){
      view.replaceChildren()
      let pending=0,missing=0
      for(const [code,n] of used){
        const value=have.items[code]
        if(value==null)pending++
        else missing+=Math.max(0,n-value)
      }
      note.textContent=info(grid)+' · '+used.size+' 色 · 已知缺 '+missing+' 颗 · '+pending+' 色未盘点'
      const q=input.value.trim().toUpperCase(),mode=filter.selectedIndex
      const entries=palette.filter(({code,membership})=>{
        if(!code.includes(q))return false
        const n=used.get(code),v=have.items[code]
        return [n>0,true,n>0&&v!=null&&v<n,v==null,membership==='CORE221',membership!=='CORE221'][mode]
      })
      entries.sort((a,b)=>Number(b.code===q)-Number(a.code===q)||(used.get(b.code)||0)-(used.get(a.code)||0))
      for(const {code} of entries){
        const b=button(view,'',()=>show(code))
        b.dataset.code=code
        const color=el('b',code,b)
        color.style.background=colors.get(code);color.style.color=labelInk(colors.get(code))
        const n=used.get(code)||0,v=have.items[code]
        el('span','用 '+n,b);el('span',v==null?'未登记':'有 '+v,b)
        el('span',v==null?'待核对':v<n?'缺 '+(n-v):'足够',b,v<n?'shortage':'')
      }
      if(!entries.length)el('p','未找到色号。试试切到「全部 313 色」。',view)
      show(entries.some(x=>x.code===key)&&!q?key:entries[0]?.code)
    }
    async function ledger(){
      const records=await recent(fingerprint)
      log.replaceChildren()
      if(!records.length)return
      button(log,'撤回最近一笔',async()=>{
        const rec=records[0]
        if(have.version!==rec.version)throw Error('账本已更新，请重新打开豆仓')
        if(!confirm('撤回 '+rec.code+' 最近一笔，库存恢复为 '+(rec.before??'未知')+'？'))return
        have=await adjust(fingerprint,have,rec.code,rec.before,'撤回')
        render();await ledger()
      }).disabled=records[0].reason==='撤回'
      for(const e of records)el('p',e.code+'　'+e.reason+'　'+(e.before??'未知')+' → '+(e.amount??'未知')+'　'+new Date(e.time).toLocaleString('zh-CN'),log)
    }
    filter.onchange=render;input.oninput=render
    render();await ledger()
  }
  return {shelf:start(shelf),keep:start(()=>archive(project())),guide:start(()=>archive(project(),true)),stock:start(()=>stock(project()))}
}
