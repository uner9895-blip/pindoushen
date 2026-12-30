// Prepended to the public entry point. A failed ES module remains failed for this document.
// Retry a cold GET once, never a download, an API call, an active form or an open workspace.
;(()=>{
  const key='pds:startup-retry:1'
  const events=new AbortController()
  const on=(type,fn)=>window.addEventListener(type,fn,{capture:true,signal:events.signal})
  const active=()=>document.getElementById('go')?.disabled===true
  let touched=false,failed=false
  for(const type of ['pointerdown','keydown','input','submit'])on(type,()=>{touched=true})
  // A click may precede execution of this deferred module, especially on a slow connection.
  const safe=()=>active()&&!touched&&!navigator.userActivation?.hasBeenActive&&
    performance.now()<15000&&navigator.onLine&&!document.hidden&&
    !document.getElementById('query')?.value&&
    !document.querySelector('dialog[open],input:focus,textarea:focus,[contenteditable=true]:focus')
  function offer(){
    if(!active()||document.getElementById('pds-retry'))return
    const bar=document.createElement('div')
    bar.id='pds-startup';bar.setAttribute('role','alert')
    bar.textContent='页面未加载完整。'
    const button=document.createElement('button')
    button.id='pds-retry';button.type='button';button.textContent='重新加载'
    button.onclick=()=>{if(active())location.reload()}
    bar.append(button);document.body.append(bar)
  }
  function fail(){
    if(failed||!active())return
    failed=true
    try{
      const last=Number(sessionStorage.getItem(key)||0)
      if(safe()&&Date.now()-last>60000){
        sessionStorage.setItem(key,String(Date.now()))
        setTimeout(()=>{
          events.abort()
          if(safe())location.reload()
          else offer()
        },800)
        return
      }
    }catch{/* A restricted browser can still use the manual action. */}
    events.abort()
    offer()
  }
  on('pds-startup-failed',fail)
  on('pds-startup-ready',()=>events.abort())
})()

// The public builder provides the cloud transport. Loopback sessions retain their own local API.
const online=document.querySelector('script[data-member-mail]')?.dataset.memberMail==='online'
const live=online?await import('./transport.js?space1').catch(error=>{window.dispatchEvent(new Event('pds-startup-failed'));throw error}):null
const base='./members/',btn=document.getElementById('my-space')
const ticket=online?null:location.hash.match(/^#manage-([a-f0-9]{64})$/)?.[1]
if(ticket)history.replaceState(null,'','#gallery')
let owner='',data,current,working=false,tab='pending',shell
const results={pending:'待审核',published:'已发布',rejected:'已退回',unpublished:'已下架'}
const panel=document.createElement('dialog')
panel.id='member-desk'
panel.setAttribute('aria-labelledby','desk-heading')
panel.innerHTML=`<header><div><small id="desk-label"></small><h2 id="desk-heading"></h2></div>
  <button type="button" id="desk-close">关闭 ×</button></header>
  <p class="desk-message" role="status"></p><section id="desk-body"></section>`
const wall=document.createElement('section')
wall.id='reader-wall'
document.querySelector('#shelf').before(wall)
document.body.append(panel)
const q=s=>panel.querySelector(s),body=q('#desk-body'),message=q('.desk-message')
const date=s=>new Date(s).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
const el=(tag,parent,text,cls)=>{
  const e=document.createElement(tag)
  if(cls)e.className=cls
  if(text!=null)e.textContent=text
  parent.append(e)
  return e
}
const action=(root,label,fn,cls)=>{
  const b=el('button',root,label,cls)
  b.type='button';b.onclick=()=>run(fn);return b
}
function say(s,bad=false){message.textContent=s;message.classList.toggle('failed',bad)}
async function run(fn){
  if(working)return
  working=true
  panel.setAttribute('aria-busy','true')
  q('#desk-close').disabled=true
  try{await fn()}catch(e){
    if(!panel.open)show('操作未完成')
    say(e.message||'没有完成，请刷新后再试',true)
  }
  finally{working=false;panel.removeAttribute('aria-busy');q('#desk-close').disabled=false}
}
async function api(path,fields,blob=false){
  if(live)return live.request(path,fields,blob,say)
  const headers={}
  if(path.startsWith('manage/')&&owner)headers['X-Desk-Session']=owner
  const opts={headers,cache:'no-store',redirect:'error'}
  if(fields!==undefined){
    headers['Content-Type']='application/json'
    opts.method='POST';opts.body=JSON.stringify(fields)
  }
  let res
  try{res=await fetch(base+path,opts)}catch{throw Error('本机服务未连接，请重新打开图纸馆')}
  if(res.ok&&blob)return res.blob()
  const payload=await res.json()
  if(res.status===403&&path.startsWith('manage/')){
    owner='';caption();show('请重新打开站主管理')
    el('p',body,'站主窗口已过期或已在另一窗口打开。请在这台电脑上双击「打开站主管理」。')
  }
  if(!res.ok)throw Error(payload.error||'请刷新后再试')
  return payload
}
const urls=new Set()
function release(){

  for(const url of urls)URL.revokeObjectURL(url)
  urls.clear()
}
function urlFor(file){
  const url=URL.createObjectURL(file)
  urls.add(url);return url
}
function show(title,large=false){
  release()
  panel.classList.toggle('wide',large)
  q('#desk-heading').textContent=title
  q('#desk-label').textContent=live?'拼豆神　/　图纸馆':owner?'拼豆神　/　本机站主':'拼豆神　/　本机试用'
  body.replaceChildren();say('')
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
}
function caption(){
  shell?.reflect()
  btn.hidden=false
  btn.textContent=owner?'站主管理':current?.user?(live?'个人主页':'我的图纸'):'登录 / 注册'
}
panel.oncancel=e=>{if(working)e.preventDefault()}
panel.onclose=()=>{if(!panel.open){pending=null;release();body.replaceChildren()}}
q('#desk-close').onclick=()=>{if(!working)panel.close()}
const mailMode=document.querySelector('script[data-member-mail]')?.dataset.memberMail
function login(mode='login',previous=''){
  const [title,submitLabel]={
    login:['登录拼豆神','登录'],register:['邮箱注册','注册并进入'],
    bind:['绑定旧账号','绑定并登录'],reset:['找回密码','重设密码']
  }[mode]
  const proof=mode!=='login',bind=mode==='bind',reset=mode==='reset'
  const single=mailMode==='self'&&mode==='register'
  show(title)
  if(!mailMode){
    say('当前窗口连着旧版服务。请关闭此窗口，打开新的邮箱试用版。',true)
    return
  }
  const info=bind?'只需绑定一次。原来的投稿和今日领取记录都会保留。':
    reset?'用注册邮箱收验证码。重设后，请在所有设备上重新登录。':
    single?'本次只给你自己的 QQ 邮箱发一封验证邮件，请留在此页完成注册。':
    mailMode==='self'?'仅限本次试用期间注册的账号。':
    live?'登录后可以制图、跟拼、投稿和收藏。每天选 '+(current?.daily?.maximum||1)+' 件图纸，总图、镜像和清单各下载一次。':
    '每天免费领 '+(current?.daily?.maximum||1)+' 件，同件当天可重复下载。'
  el('p',body,info)
  const form=el('form',body)
  form.id='desk-login'
  form.innerHTML=`
    <label>邮箱<input name="email" type="email" required autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" placeholder="${'填写常用邮箱'}"></label>
    ${proof?' <div class="desk-code"><label>邮箱验证码<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 位数字" required></label><button type="button" id="desk-send">获取验证码</button></div>':''}
    ${bind?'<label>旧用户名<input name="username" required autocomplete="nickname" minlength="2" maxlength="24" placeholder="以前注册的用户名"></label>':''}
    <label>${bind?'原密码':reset?'新密码':'密码'}<input name="password" type="password" autocomplete="${bind||!proof?'current-password':'new-password'}" required minlength="${proof&&!bind?8:1}" maxlength="64" placeholder="${proof&&!bind?'8 至 64 位，请勿使用常用密码':'请输入密码'}"></label>
    ${!live&&mode==='register'?'<details class="desk-nickname"><summary>设置投稿昵称（选填）</summary><label>昵称<input name="username" autocomplete="nickname" minlength="2" maxlength="24" pattern="[a-zA-Z0-9_一-龥]{2,24}" placeholder="不填会自动取名"></label></details>':''}
    <div class="desk-actions"><button type="submit" class="desk-primary">${submitLabel}</button><button type="button" id="desk-switch">${proof?'返回登录':'注册新账号'}</button></div>`
  const {email,code}=form.elements
  email.value=previous
  const switchTo=m=>{if(!working)login(m,email.value)}
  q('#desk-switch').onclick=()=>switchTo(proof?'login':'register')
  if(!proof&&mailMode!=='self'){
    const row=el('div',body,null,'desk-login-options')
    for(const [label,name] of [['忘记密码','reset'],['旧账号绑定邮箱','bind']]){
      if(live&&name==='bind')continue
      const b=el('button',row,label)
      b.type='button';b.onclick=()=>switchTo(name)
    }
  }
  el('small',body,
    mailMode==='self'?'这里的密码是拼豆神试用密码。不要填写 QQ 密码或邮箱授权码。':
    mailMode==='disabled'?'发信尚未开启，暂无法获取验证码。':'邮箱不会公开，头像与昵称审核后才展示。')
  let ticket='',sentTo='',waitUntil=0,timer
  const send=q('#desk-send')
  const address=()=>email.value.trim().toLowerCase()
  function refresh(){
    clearTimeout(timer)
    if(!form.isConnected)return
    if(single&&sentTo){
      send.disabled=true
      send.textContent='已发送'
      return
    }
    const seconds=sentTo===address()?Math.ceil((waitUntil-Date.now())/1000):0
    send.disabled=seconds>0||mailMode==='disabled'
    send.textContent=seconds>0?seconds+' 秒后重发':sentTo===address()&&ticket?'重新发送':'获取验证码'
    if(seconds>0)timer=setTimeout(refresh,500)
  }
  if(proof){
    refresh()
    email.oninput=()=>{code.value='';say('');refresh()}
    send.onclick=()=>run(async()=>{
      if(!email.reportValidity())return
      const to=address()
      say('正在申请验证码…')
      email.readOnly=true
      code.value=''
      try{
        const data=await api('email/start',{email:to,purpose:mode})
        ticket=data.ticket;sentTo=to;waitUntil=Date.now()+data.wait*1000
        code.value='';refresh()
        say(single?'请查收邮件，验证码 5 分钟内有效。过期后请重新打开验证窗口。':
          (mailMode==='test'?'请查看本机测试收件箱':'请查看邮箱')+'，验证码 5 分钟内有效。')
        code.focus()
      }finally{email.readOnly=single&&!!sentTo}
    })
  }
  form.onsubmit=e=>{
    e.preventDefault()
    run(async()=>{
      if(proof&&(!ticket||sentTo!==address()))throw Error('请先为当前邮箱获取验证码')
      const fields=Object.fromEntries(new FormData(form))
      say(proof?'正在核对…':'正在登录…')
      try{await api(mode,proof?{...fields,ticket}:fields)}
      catch(err){
        if(proof&&!err.message.includes('验证码')){
          code.value='';ticket=''
          throw Error(err.message+(single?'。请重新打开验证窗口后再试。':'。请重新获取验证码后再试。'))
        }
        throw err
      }
      form.reset()
      if(reset){
        login('login',fields.email)
        say('密码已重设，请用新密码登录。')
      }else await continueAfterLogin()
    })
  }
}
function card(item,root){
  const row=el('article',root,null,'desk-work')
  const img=el('img',row)
  img.alt=item.title
  img.src=live?'data:image/png;base64,'+item.thumb:base+'image?id='+item.id
  const info=el('div',row)
  el('strong',info,item.title)
  el('small',info,(results[item.status]||'处理中')+'　'+date(item.updatedAt))
  if(item.reason)el('p',info,'站主留言　'+item.reason)
}
async function refresh(){
  current=await api('me')
  caption();showBalance(current.daily)
  if(!current.user)login()
  return current
}
async function logout(){
  await api('logout',{})
  current=null;caption();await refresh()
  say('已退出登录')
}
async function account(){
  if(shell)return shell.profile.home()
  current=await api('me');caption();showBalance(current.daily)
  if(!current.user){login();return}
  show('我的图纸')
  const {user,remaining,posts}=current
  const top=el('div',body,null,'desk-between')
  el('strong',top,user.name)
  if(live&&current.admin)action(top,'站主管理',()=>dashboard('pending'),'desk-primary')
  action(top,'退出登录',async()=>{await api('logout',{});current=await api('me');caption();showBalance(current.daily);login();say('已退出登录')})
  today(current.daily)
  el('h3',body,'我的投稿')
  if(user.status==='active'&&remaining>0){
    action(body,'＋ 提交色号总图',compose,'desk-primary')
    el('small',body,'今日还可投 '+remaining+(live?' 件':' 件 · 仅本机测试'))
  }else el('p',body,user.status==='active'?'今天的投稿次数已用完。':'此账号已暂停投稿，仍可查看记录。')
  if(!posts.length)el('p',body,'暂时没有投稿。提交后可在这里看审核结果。','desk-empty')
  for(const item of posts)card(item,body)
  action(body,'刷新审核状态',account)
}
function compose(){
  show('提交作品')
  body.innerHTML=`<form id="desk-upload">
    <label>作品名<input name="title" maxlength="60" required placeholder="为作品起个名字"></label>
    <label>色号总图 · PNG<input type="file" name="picture" required accept="image/png"></label>
    <img class="desk-sample" hidden alt="即将提交的图片">
    <small>${live?'PNG 最大 4 MiB。':'仅用测试图，最多 15 MiB。'}只提交这一张图片，不交原照片和工程。审核通过后，游客只能看预览，登录用户可以领取。</small>
    <label>给站主的说明（选填）<textarea name="summary" rows="2" maxlength="300"></textarea></label>
    <label class="desk-agree"><input type="checkbox" required name="permission">我有权分享这张图，同意审核通过后展示预览及登录后免费领取。</label>
    <div class="desk-actions"><button class="desk-primary">提交审核</button></div></form>`
  const form=q('#desk-upload'),picture=form.elements.picture,preview=q('.desk-sample')
  picture.onchange=()=>{
    const file=picture.files[0]
    release();preview.hidden=true;say('')
    if(!file)return
    if(file.size>(live?4:15)*1024*1024||file.type!=='image/png'){
      say('请选一张不超过 '+(live?'4':'15')+' MiB 的 PNG 图纸',true);picture.value='';return
    }
    preview.src=urlFor(file);preview.hidden=false
  }
  action(q('.desk-actions'),'返回',account)
  form.onsubmit=e=>{
    e.preventDefault()
    run(async()=>{
      say('正在核对文件…')
      const file=picture.files[0]
      const png=await new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onerror=()=>reject(Error('文件读取失败，请重新选择'))
        reader.onload=()=>resolve(reader.result.split(',')[1])
        reader.readAsDataURL(file)
      })
      await api('submit',{title:form.elements.title.value,summary:form.elements.summary.value,png,permission:form.elements.permission.checked})
      if(shell)await shell.profile.home(1);else await account()
      say('已交给站主，审核前仅你和站主可见。')
    })
  }
}
async function drawWall(page=1){
  const list=await api('wall?page='+page)
  wall.hidden=!list.total;wall.replaceChildren()
  if(!list.total)return
  const head=el('div',wall,null,'desk-between')
  const expanded=wall.dataset.open==='yes'
  if(live){
    const toggle=el('button',head,'玩家投稿 · '+list.total,'pds-switch')
    toggle.setAttribute('aria-expanded',String(expanded))
    toggle.setAttribute('aria-controls','pds-contributions')
    toggle.onclick=()=>{
      const active=wall.dataset.open!=='yes'
      wall.dataset.open=active?'yes':'no'
      toggle.setAttribute('aria-expanded',String(active))
    }
  }else el('h3',head,'玩家投稿 · '+list.total)
  if(page>1)action(head,'上一页',()=>drawWall(page-1))
  if(list.hasMore)action(head,'下一页',()=>drawWall(page+1))
  const holder=el('div',wall,null,'desk-strip')
  holder.id='pds-contributions'
  for(const item of list.items){
    const card=el('article',holder)
    const a=el('a',card)
    a.target='_blank';a.rel='noopener';a.dataset.work=item.title;a.href=base+'image?id='+item.id
    const im=el('img',a);im.src=live?'data:image/png;base64,'+item.thumb:base+'thumb?id='+item.id;im.alt=item.title
    el('strong',card,item.title)
    if(shell&&item.author)action(card,item.by,()=>shell.profile.author(item.author),'pds-author')
    else el('small',card,'作者　'+item.by)
    if(shell){
      el('small',card,'色数、颗数未知')
      shell.favorite(card,item.id,item.title)
    }
    const link=el('a',card,'下载总图')
    link.href=base+'download?id='+item.id;link.download=item.title+'.png';link.dataset.work=item.title
  }
}

const tabs={pending:'待审核',...(live?{profiles:'资料审核'}:{}),published:'已发布',archive:'退回与下架',users:'用户',downloads:'下载记录',policy:'领取规则'}
function count(label,n,at){
  const b=el('button',at)
  el('strong',b,n);el('small',b,label);return b
}
async function dashboard(next=tab,page=0){
  data=await api('manage/data')
  tab=next
  show('站主管理',true)
  const {posts,users,downloads}=data
  const totals=el('div',body,null,'desk-totals')
  for(const [name,n] of [['pending',posts.filter(s=>s.status==='pending').length],['published',posts.filter(s=>s.status==='published').length],
      ['users',users.length],['downloads',downloads.reduce((total,item)=>total+item.count,0)]]){
    const b=count(name==='downloads'?'下载请求':tabs[name],n,totals)
    b.onclick=()=>run(()=>dashboard(name))
  }
  const menu=el('div',body,null,'desk-tabs')
  for(const [key,label] of Object.entries(tabs)){
    // Re-selecting the policy tab must not replace a form as the operator types.
    const b=action(menu,label,()=>key===tab&&key==='policy'?q('#desk-rule input')?.focus():dashboard(key))
    b.setAttribute('aria-pressed',String(key===tab))
  }
  if(tab==='profiles')await shell.profile.moderation(page)
  else if(tab==='policy')rules(data.daily)
  else if(tab==='users'){
    for(const user of users){
      const row=el('div',body,null,'desk-line')
      const col=el('div',row)
      el('strong',col,user.name);el('small',col,'注册于 '+date(user.created)+' · 投稿 '+user.posts+' 件')
      const active=user.status==='active'
      if(live&&user.id===current?.user?.id){el('small',row,'站主');continue}
      action(row,active?'暂停投稿':'恢复投稿',async()=>{
        await api('manage/user',{id:user.id,action:active?'suspend':'activate'})
        await dashboard()
        say(user.name+(active?' 已暂停投稿':' 已恢复投稿'))
      })
    }
    if(!users.length)el('p',body,'还没有人注册。','desk-empty')
  }else if(tab==='downloads'){
    el('p',body,live?'每个文件每天最多下载一次。此处统计后台放行次数，无法确认是否保存到设备。':'这里统计本机版提供文件的次数。只看图不算下载，也无法得知对方是否存进了相册。')
    if(data.warning)el('p',body,'部分下载记录未能保存或读取，合计可能不完整。')
    for(const item of downloads){
      const row=el('div',body,null,'desk-line')
      const col=el('div',row)
      el('strong',col,item.title);el('small',col,'最近一次　'+date(item.time))
      el('strong',row,item.count+' 次')
    }
    if(!downloads.length)el('p',body,'暂无下载记录。','desk-empty')
  }else{
    const list=posts.filter(s=>tab==='archive'?['unpublished','rejected'].includes(s.status):s.status===tab)
    if(!list.length)el('p',body,tab==='pending'?'没有待审稿件。玩家提交的色号总图会先到这里。':'这里还没有作品。','desk-empty')
    for(const item of list){
      const row=el('div',body,null,'desk-line')
      const col=el('div',row)
      el('strong',col,item.title);el('small',col,item.by+'　·　'+results[item.status]+'　·　'+date(item.updatedAt))
      action(row,tab==='pending'?'看图审核':'查看详情',()=>review(item),'desk-primary')
    }
  }
  const bottom=el('div',body,null,'desk-between')
  el('small',bottom,'原馆藏 '+data.plates+' 张正向图另计 · 投稿占用 '+(data.usage/1048576).toFixed(2)+' MiB')
  const buttons=el('div',bottom,null,'desk-actions')
  action(buttons,'刷新',async()=>{await dashboard();await drawWall()})
  if(live)action(buttons,'返回个人主页',account)
  else action(buttons,'退出管理',async()=>{await api('manage/leave',{});owner='';caption();panel.close()})
}
async function review(item){
  const img=await api('manage/image?id='+item.id,undefined,true)
  show(item.title,true)
  const view=el('div',body,null,'desk-review')
  const pane=el('div',view,null,'desk-img')
  const pic=el('img',pane);pic.alt='待审总图';pic.src=urlFor(img)
  pic.onclick=()=>pane.classList.toggle('inspect')
  const side=el('div',view)
  el('strong',side,item.by+'　·　'+results[item.status])
  el('small',side,item.w+' × '+item.h+' 像素　·　点图切换原尺寸')
  el('p',side,item.summary||'作者未填写说明。')
  if(item.reason)el('p',side,item.reason)
  const reason=el('textarea',side)
  reason.rows=3;reason.maxLength=200;reason.placeholder='退回或下架时写下原因，作者可以看到'
  reason.setAttribute('aria-label','审核原因')
  const bottom=el('div',side,null,'desk-actions')
  const decide=async action=>{
    if(action!=='approve'&&!reason.value.trim()){reason.focus();throw Error('请先填写原因')}
    await api('manage/review',{id:item.id,version:item.updatedAt,action,reason:reason.value.trim()})
    await dashboard();await drawWall()
    say(action==='approve'?(live?'已在图纸馆展示，登录后可领取。':'已在本机图纸馆展示，登录后可领取。'):action==='reject'?'已退回，作者能看到原因。':'已下架，下载入口已关闭。')
  }
  if(item.status==='pending'){
    el('small',side,'通过后，游客看预览，登录用户可按每日限额领取。')
    action(bottom,'通过并展示',()=>decide('approve'),'desk-primary')
    action(bottom,'退回',()=>decide('reject'))
  }else if(item.status==='published')action(bottom,'下架',()=>decide('unpublish'))
  else reason.hidden=true
  action(bottom,'返回列表',()=>dashboard())
}
// The server enforces access. The local UI only explains the choice before
// opening a full chart, importing it into the bench or asking for a download.
const note=document.createElement('div')
note.id='day-note'
wall.before(note)
let pending=null,forward=null
const workId=id=>/^\d{3}-/.test(id)?'book-'+id.slice(0,3):id
const books=new Map()
let resetTimer
function scheduleReset(daily){
  clearTimeout(resetTimer)
  if(!daily.player)return
  const next=Date.parse(daily.day+'T00:00:00+08:00')+86400000
  // Relative to the server clock, even when the device is abroad.
  const wait=next-(daily.checkedAt||Date.now())
  if(!Number.isFinite(wait)||wait<0||wait>86400000)return
  resetTimer=setTimeout(async()=>{
    try{
      const d=await api('daily')
      showBalance(d)
      if(panel.open&&q('.desk-today')&&!working&&d.player){
        const old=q('.desk-today')
        const holder=document.createElement('div')
        today(d,holder)
        old.replaceWith(holder.firstChild)
        say('北京时间已过零点，领取与下载次数已更新。')
      }
    }catch{note.textContent='新一天的名额尚未读取，请刷新。'}
  },wait+250)
}
function showBalance(daily){
  if(!daily)return
  if(live){
    scheduleReset(daily)
    if(current?.user&&current.user.id===daily.player)current.daily=daily
    else if(!daily.player&&current?.user){current=null;caption()}
    for(const a of document.querySelectorAll('a[download]')){
      const u=new URL(a.href)
      const id=u.searchParams.get('id')||u.pathname.split('/').at(-1)
      a.classList.toggle('pds-taken',daily.downloaded?.includes(id)===true)
    }
  }
  note.replaceChildren()
  const summary=daily.remaining?'今天还可领 '+daily.remaining+' 件':'今天的名额已用完'
  el('strong',note,daily.player?summary:'游客预览')
  el('span',note,daily.player?(live?'看图和跟拼不限次数 · 每份文件每天下载一次':'已领图纸可重下 · 北京时间零点更新'):'登录后每天免费领 '+daily.maximum+' 件，正向、镜像和清单合计一件')
  if(daily.player&&!owner)action(note,'查看今日领取',()=>shell?shell.profile.home(2):account())
}
function rules(ob){
  const {maximum,revision,total,people}=ob
  el('p',body,'今天有 '+people+' 人领取，共计 '+total+' 件。'+(live?'同一作品的总图、镜像和清单各能下载一次。查看和跟拼不限次数。':'同一账号重复下载同一作品只计一件。'))
  const form=el('form',body)
  form.id='desk-rule'
  form.innerHTML='<label>每个免费账号每天能领几件<input name="maximum" type="number" min="1" max="100" required step="1"></label><small>按北京时间每天零点重置。修改后立即生效，今天领过的作品仍可重下。游客只看预览，自己制图不扣名额。</small><div class="desk-actions"><button class="desk-primary">保存规则</button></div>'
  if(live)form.previousElementSibling.textContent='今天有 '+people+' 人领取，共计 '+total+' 件。看图和跟拼不限次数，下载按文件分别记录。'
  if(live)form.querySelector('small').textContent='北京时间零点更新。每件已有的总图、镜像、清单各限一次，查看和跟拼不扣下载次数。'
  form.elements.maximum.value=maximum
  form.onsubmit=e=>{
    e.preventDefault()
    run(async()=>{
      const maximum=form.elements.maximum.valueAsNumber
      await api('manage/daily',{maximum,revision})
      await dashboard('policy')
      say('已保存。每个免费账号每天可以领取 '+maximum+' 件。')
    })
  }
}
function today(daily,parent=body){
  const group=el('section',parent,null,'desk-today')
  el('strong',group,'今日已领 '+daily.picked.length+' 件 · '+(daily.remaining?'还可领 '+daily.remaining+' 件':'明天再领'))
  el('small',group,live?'北京时间零点更新 · 每份文件各下载一次':'北京时间零点更新 · 当天可重复下载')
  for(const key of daily.picked){
    const row=el('div',group,null,'desk-between')
    const item=books.get(key)
    if(!item){
      const entry=current.daily.submitted?.find(v=>v.id===key)
      if(!entry){el('small',row,'这件投稿已下架');continue}
      el('span',row,entry.title)
      if(daily.downloaded?.includes(key)){el('small',row,'总图已下载');continue}
      const a=el('a',row,live?'下载总图':'重下总图')
      a.href=base+'download?id='+key;a.download=entry.title+'.png';a.dataset.work=entry.title
      continue
    }
    el('span',row,item.name)
    for(const [k,title] of [['normal','正向'],['mirror','镜像'],['list','清单']])if(item[k]){
      if(daily.downloaded?.includes(item[k].split('/').at(-1))){el('small',row,title+'已下载');continue}
      const a=el('a',row,title)
      a.href=item[k];a.download=item.name+'_'+title+'.png'
    }
  }
}
function gate(task){
  pending=task
  login()
}
async function continueAfterLogin(){
  current=await api('me')
  caption()
  showBalance(current.daily)
  const again=pending
  pending=null
  if(again)return again()
  return account()
}
function ready(doIt){
  panel.close()
  return doIt()
}
async function choose(id,title,doIt,reason){
  const d=await api('daily')
  showBalance(d)
  const key=workId(id)
  if(!d.player)return gate(()=>choose(id,title,doIt,reason))
  if(live&&reason==='首次下载'&&d.downloaded?.includes(id)){
    show('这份文件今天已下载')
    el('p',body,'北京时间零点刷新。今天仍能查看色号、跟拼和下载其他未领取的文件。')
    today(d)
    return
  }
  if(d.picked.includes(key))return ready(doIt)
  show(d.remaining?'领取图纸':'今日名额已用完')
  if(!d.remaining){
    el('p',body,'明天零点（北京时间）恢复 '+d.maximum+' 个名额。今天已领的图纸仍然可以打开。')
    const options=el('div',body,null,'desk-actions')
    action(options,'查看已领作品',account,'desk-primary')
    action(options,'继续逛',()=>panel.close())
    return
  }
  const work=books.get(key)
  const rowInfo=el('div',body,null,'desk-claim')
  const thumb=el('img',rowInfo)
  thumb.src=work?.thumb||(live?live.thumbnail(id):base+'thumb?id='+id)
  thumb.alt=''
  const info=el('div',rowInfo)
  el('strong',info,title)
  el('small',info,work?work.size.replace('x',' × ')+' 格':'玩家投稿')
  el('p',body,d.remaining===1?'这是今天最后一个免费名额。':reason+'使用 1 个名额，领取后剩 '+(d.remaining-1)+' 个。')
  el('small',body,live?'选定后，今天可反复看图、跟拼。已有的总图、镜像、清单各可下载一次，北京时间零点更新。':work?'正向、镜像、清单和「去拼豆」合计一件，今天可以重复使用。':'今天重复下载这份投稿，不再扣名额。')
  const row=el('div',body,null,'desk-actions')
  action(row,'确认领取',async()=>{
    const accepted=await api('claim',{id,day:d.day,revision:d.revision,player:d.player})
    showBalance(accepted)
    return ready(doIt)
  },'desk-primary')
  action(row,'先不领',()=>panel.close())
}
function fullPreview(id,title,img,doIt){
  show(title)
  const preview=el('img',body,null,'desk-cover')
  preview.src=img;preview.alt='作品预览'
  el('small',body,'预览不占名额。登录领取后能查看完整色号图。')
  const row=el('div',body,null,'desk-actions')
  action(row,'查看色号总图',()=>choose(id,title,doIt,'首次查看总图'),'desk-primary')
  action(row,'返回',()=>panel.close())
}
function download(id,filename){
  if(live)return live.save(id,filename).then(()=>{
    if(current?.daily?.downloaded){
      if(!current.daily.downloaded.includes(id))current.daily.downloaded.push(id)
      showBalance(current.daily)
    }
    shell.toast('已请求保存 · 这份文件今天已下载')
  })
  const a=document.createElement('a')
  a.href=base+(id.startsWith('sub_')?'download':'file')+'?id='+id
  a.download=filename
  document.body.append(a)
  forward=a
  try{a.click()}finally{forward=null;a.remove()}
}
function pass(element){
  forward=element
  try{element.click()}finally{forward=null}
}
function toolsLogin(next){
  if(owner){show('请用普通窗口体验制图');el('p',body,'这里是站主审核窗口。请双击「打开图纸馆」使用测试账号体验。');return}
  gate(()=>{panel.close();next()})
}
function protectedRoute(){
  const hash=location.hash
  if(!['#make','#bench'].includes(hash)||current?.user)return false
  history.replaceState(null,'','#gallery')
  if(!panel.open)toolsLogin(()=>{location.hash=hash})
  return true
}
function handleLink(e){
  const a=e.target.closest?.('a,button')
  if(!a||a===forward)return
  if(a.matches('#go,#openBench,a[href="#make"],a[href="#bench"]')){
    if(current?.user&&!live)return
    e.preventDefault();e.stopImmediatePropagation()
    if(!current?.user)toolsLogin(()=>pass(a))
    else run(async()=>{
      const d=await api('daily')
      showBalance(d)
      if(!d.player)return toolsLogin(()=>pass(a))
      if(d.player!==current?.user?.id)throw Error('账号已变化，请重新打开网站')
      pass(a)
    })
    return
  }
  const bench=a.matches('.toBench')
  const source=bench?a.parentElement.querySelector('a[download]'):a
  if(!source?.href)return
  const u=new URL(source.href)
  if(u.origin!==location.origin)return
  const match=/^\/pindoushen\/books\/(\d{3}-(?:normal|mirror|list)\.png)$/.exec(u.pathname)
  const id=match?.[1]||(/^\/pindoushen\/members\/(download|image)$/.test(u.pathname)?u.searchParams.get('id'):null)
  if(!id)return
  e.preventDefault();e.stopImmediatePropagation()
  const item=books.get(workId(id))
  const title=item?.name||source.dataset.work||'这件投稿'
  const art=item?.thumb||(live?live.thumbnail(id):base+'thumb?id='+id)
  run(async()=>{
    if(owner){toolsLogin(()=>{});return}
    if(bench)return choose(id,title,()=>pass(a),'打开馆藏原图去拼豆')
    if(a.hasAttribute('download'))return choose(id,title,()=>download(id,a.download),'首次下载')
    fullPreview(id,title,art,async()=>{
      show(title,true)
      const img=el('img',body,null,'desk-full')
      img.src=live?urlFor(await live.image(id)):u.href;img.alt=title
      img.onclick=()=>img.classList.toggle('actual')
      img.onerror=()=>say('图纸未能打开，请刷新并核对登录及发布状态。',true)
    })
  })
}
async function boot(){
  if(live){
    window.pdsOriginal=live.response
    const {integrate}=await import('./atelier.js?space1')
    shell=integrate({el,action,api,body,show,run,say,books,compose,today,dashboard,logout,live,refresh,drawWall,
      card,panel,btn,gate,login,current:()=>current,protectedRoute,showBalance})
    window.addEventListener('pds-session-expired',()=>{
      current=null;caption()
      note.textContent='登录已过期，请重新登录。'
      if(['#make','#bench'].includes(location.hash)){
        const route=location.hash
        if(!panel.open){
          gate(()=>{panel.close();location.hash=route})
          panel.addEventListener('close',()=>{
            if(!current?.user&&location.hash===route)location.hash='gallery'
          },{once:true})
        }
      }
    })
  }
  document.addEventListener('click',handleLink,true)
  window.addEventListener('hashchange',protectedRoute,true)
  window.pdsBookAccess=(id,open)=>{
    const item=books.get(workId(id))
    if(item)run(()=>choose(id,item.name,open,'在拼豆台读取这张图'))
  }
  if(live){
    const requested=['#make','#bench'].includes(location.hash)
    if(requested){
      try{current=await api('me')}catch{}
      protectedRoute()
    }
    await import('../index.js?shelf3')
    document.getElementById('go').disabled=false;window.dispatchEvent(new Event('pds-startup-ready'))
    caption()
  }
  try{
    const r=await fetch(live?'./catalog.json?shelf3':'./catalog.json',{cache:'no-store'})
    for(const item of await r.json())books.set(workId(item.normal.split('/').at(-1)),item)
    const fresh=await api('me')
    if(!live||!working&&(!current||current.user?.id===fresh.user?.id)){current=fresh;showBalance(current.daily)}
  }catch{note.textContent='未能读取登录状态，请刷新后重试。'}
  caption()
  if(!ticket)protectedRoute()
  if(!live)await import('../index.js?flow1')
  if(shell&&!panel.open){
    const url=new URL(location.href),id=url.searchParams.get('author')
    if(id){
      url.searchParams.delete('author')
      history.replaceState(history.state,'',url)
      await run(()=>shell.profile.author(id))
    }
  }

  if(ticket)await run(async()=>{
    show('站主管理',true)
    owner=(await api('enter',{ticket})).token
    caption();showBalance(current.daily);await dashboard()
  })
  drawWall().catch(()=>{wall.hidden=true})
}
btn.onclick=()=>run(async()=>{
  show(owner?'站主管理':'我的图纸')
  if(owner)await dashboard()
  else await account()
})
boot().catch(()=>{note.textContent='图纸馆启动失败，请检查网络后重试。';window.dispatchEvent(new Event('pds-startup-failed'))})

window.addEventListener('focus',async()=>{
  if(panel.open)return
  try{
    const fresh=await api('me')
    if(panel.open||working)return
    current=fresh;caption();showBalance(current.daily)
    await drawWall()
  }catch{}
})
window.addEventListener('hashchange',()=>{if(location.hash==='#gallery')drawWall().catch(()=>{})})
