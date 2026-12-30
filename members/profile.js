// Private profile and server-projected public page use different response shapes.
export function profiles(ctx){
  const {el,action,api,panel,body,show,run,say,books,compose,today,dashboard,logout,live,refresh,drawWall}=ctx
  const nav=['作品','投稿','领取记录','收藏']
  function face(root,p){
    const tile=el('span',root,null,'pds-face')
    if(p?.avatar){
      const img=el('img',tile)
      img.src='data:image/png;base64,'+p.avatar
      img.alt=''
    }else tile.textContent=Array.from(p?.name||'豆')[0]
    return tile
  }
  function hero(p,label){
    const head=el('div',body,null,'pds-identity')
    face(head,p)
    const title=el('div',head)
    el('b',title,p?.name||'拼豆玩家')
    el('span',title,label)
    return head
  }
  function links(at,p){
    const url=new URL(location.href)
    url.search='';url.hash='gallery';url.searchParams.set('author',p.id)
    action(at,'复制主页链接',async()=>{
      try{await navigator.clipboard.writeText(url.href);say('已复制，别人只能看到通过审核的公开资料和已发布作品。')}
      catch{const input=el('input',body);input.value=url.href;input.readOnly=true;input.select();say('请长按或按 Ctrl+C 复制主页链接')}
    })
  }
  async function author(id,page=0,own=false){
    const p=await api('author',{id,page})
    show('公开主页',true)
    const head=hero(p,p.total+' 件已发布作品')
    const ops=el('div',head,null,'pds-controls')
    links(ops,p)
    if(own)action(ops,'返回个人主页',()=>home())
    else action(ops,'逛图纸馆',()=>{panel.close();location.hash='gallery'})
    const grid=el('div',body,null,'pds-collection')
    for(const item of p.items)tile(grid,item.id,item)
    if(!p.total)el('p',body,'还没有已发布的作品。','desk-empty')
    pager(page,p.hasMore,n=>author(id,n,own))
  }
  function pager(page,more,fn){
    if(!page&&!more)return
    const row=el('div',body,null,'desk-actions')
    if(page)action(row,'上一页',()=>fn(page-1))
    if(more)action(row,'下一页',()=>fn(page+1))
  }
  function tile(root,key,post,remove){
    const book=books.get(key),title=book?.name||post?.title
    const wrap=el('article',root,null,'pds-tile')
    if(title){
      const a=el('a',wrap)
      a.href=book?.normal||'./members/image?id='+key
      a.dataset.work=title
      const img=el('img',a)
      img.src=book?.thumb||'data:image/png;base64,'+post.thumb
      img.alt=''
      el('b',a,title)
      if(post)el('small',wrap,'玩家投稿 · 用量未知')
      const file=el('a',wrap,'下载总图')
      file.href=book?.normal||'./members/download?id='+key
      file.dataset.work=title;file.download=title+'.png'
      if(post)live.rememberCover(post)
    }else el('small',wrap,'作品暂不可用')
    if(remove)action(wrap,'取消收藏',remove)
  }
  async function home(tab=0,page=0){
    const me=await refresh()
    if(!me.user)return
    const p=await api('space',{page:tab===2?page:0,savedPage:tab===3?page:0})
    const {profile,history,items,favorites}=p
    show('个人主页',true)
    const approved=profile.published
    const head=hero(approved||{name:me.user.name},approved?'资料已公开 · 仅展示已发布作品':'当前昵称仅自己可见')
    const ops=el('div',head,null,'pds-controls')
    action(ops,'编辑资料',()=>edit(profile,me.user))
    if(approved||me.posts.some(t=>t.status==='published'))action(ops,'查看公开主页',()=>author(profile.id,0,true))
    if(me.admin)action(ops,'站主管理',()=>dashboard('pending'),'desk-primary')
    if(profile.status==='pending')el('p',body,'新头像和昵称正在审核，审核通过后才会公开。','pds-hint')
    if(profile.status==='rejected')el('p',body,'资料已退回 · '+profile.reason,'pds-hint')
    const row=el('div',body,null,'desk-tabs pds-tabs')
    for(const [i,t] of nav.entries()){
      const b=action(row,t,()=>home(i))
      b.setAttribute('aria-pressed',String(i===tab))
    }
    if(tab===0||tab===2)today(me.daily)
    const published=me.posts.filter(t=>t.status==='published')
    if(tab===0||tab===1){
      const header=el('div',body,null,'desk-between')
      el('h3',header,tab?'我的投稿':'已发布作品 · '+published.length)
      if(me.user.status==='active'&&me.remaining)action(header,'＋ 提交色号总图',compose,'desk-primary')
      else if(tab)el('small',header,me.user.status==='active'?'今日投稿已达上限':'账号已暂停投稿')
      if(tab){
        if(me.user.status==='active'&&me.remaining)el('small',body,'今天还可提交 '+me.remaining+' 件')
        for(const post of me.posts)ctx.card(post,body)
        if(!me.posts.length)el('p',body,'还没有投稿。提交后在这里查看审核进度。','desk-empty')
      }else{
        const grid=el('div',body,null,'pds-collection')
        for(const post of published)tile(grid,post.id,post)
        if(!published.length)el('p',body,'通过审核的图纸会展示在这里。你也可以先去图纸馆收藏喜欢的作品。','desk-empty')
      }
    }else if(tab===2){
      el('h3',body,'过往领取')
      const days=history.filter(d=>d.day!==me.daily.day)
      if(!days.length)el('p',body,'这一页没有更早的领取记录。')
      for(const d of days)for(const key of d.picked){
        const row=el('div',body,null,'desk-line')
        el('span',row,d.day)
        el('b',row,books.get(key)?.name||items.find(t=>t.id===key)?.title||'历史投稿')
        const variants=d.downloaded.filter(k=>k===key||'book-'+k.slice(0,3)===key)
        el('small',row,variants.map(k=>k.includes('-mirror')?'镜像':k.includes('-list')?'清单':'总图').join(' · ')||'无下载记录')
      }
      pager(page,p.hasMore,n=>home(tab,n))
    }else{
      const grid=el('div',body,null,'pds-collection')
      const posts=favorites.filter(k=>k.startsWith('sub_'))
      const keys=[...(page?[]:favorites.filter(k=>k.startsWith('book-'))),...posts.slice(page*12,page*12+12)]
      for(const key of keys)tile(grid,key,items.find(t=>t.id===key),async()=>{
        await api('favorite',{id:key,active:false})
        await home(3,keys.length===1?Math.max(0,page-1):page)
      })
      if(!keys.length)el('p',body,'在图纸馆点一下爱心，就能在这里找到作品。收藏不占领取名额。','desk-empty')
      pager(page,posts.length>(page+1)*12,n=>home(tab,n))
    }
    const footer=el('div',body,null,'desk-between pds-footer')
    action(footer,'刷新',()=>home(tab,page))
    action(footer,'退出登录',logout)
  }
  function edit(p,u){
    show('编辑资料')
    const blocked=p.status==='pending'||u.status!=='active'
    const shown=p.pending||p.published||{name:u.name}
    const head=hero(shown,blocked?p.pending?'正在审核':'账号已暂停投稿':'头像会居中裁成方形')
    const form=el('form',body)
    form.id='pds-edit'
    form.innerHTML='<label>昵称<input name="nickname" minlength="2" maxlength="24" required></label><label>选择头像<input name="avatar" type="file" accept="image/png,image/jpeg,image/webp"></label><small>支持 JPG、PNG、WebP，最多 8 MiB。只提交裁好的小头像和昵称。通过审核前，其他人仍看上次通过的资料。</small><div class="desk-actions"></div>'
    const {avatar,nickname}=form.elements
    nickname.value=shown.name
    nickname.disabled=avatar.disabled=blocked
    const row=form.querySelector('.desk-actions')
    const send=el('button',row,'提交资料审核','desk-primary')
    send.type='submit';send.hidden=blocked
    action(row,'返回',()=>home())
    let png,version=0
    avatar.onchange=async()=>{
      const rev=++version,file=avatar.files[0]
      png=undefined;say('')
      head.querySelector('.pds-face').remove()
      head.prepend(face(head,shown))
      if(!file){send.disabled=false;return}
      send.disabled=true
      try{
        if(file.size>8*1048576||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error()
        const im=await createImageBitmap(file)
        try{
          if(im.width*im.height>50000000)throw Error()
          const d=Math.min(im.width,im.height),c=document.createElement('canvas')
          c.width=c.height=128
          const g=c.getContext('2d',{alpha:false})
          g.fillStyle='#faf6ed';g.fillRect(0,0,128,128)
          g.drawImage(im,(im.width-d)/2,(im.height-d)/2,d,d,0,0,128,128)
          if(rev!==version||!form.isConnected)return
          png=c.toDataURL('image/png').split(',')[1]
          head.querySelector('.pds-face').remove();head.prepend(face(head,{avatar:png}))
        }finally{im.close()}
      }catch{if(rev===version&&form.isConnected){say('无法读取这张头像，请换一张 8 MiB 以内的普通照片。',true);avatar.value=''}}
      finally{if(rev===version)send.disabled=false}
    }
    form.onsubmit=ev=>{
      ev.preventDefault()
      if(blocked||send.disabled)return
      run(async()=>{
        await api('profile/submit',{version:p.version,name:nickname.value,png})
        await home()
        say('已提交，站主审核通过后才会公开。')
      })
    }
  }
  async function moderation(page=0){
    const list=await api('manage/profiles',{page})
    if(!list.items.length)el('p',body,'暂无待审核的头像和昵称。','desk-empty')
    for(const p of list.items){
      const row=el('section',body,null,'pds-pending')
      face(row,p)
      const box=el('div',row)
      el('b',box,p.name)
      const reason=el('input',box)
      reason.maxLength=140;reason.placeholder='退回时写原因';reason.setAttribute('aria-label','资料退回原因')
      const ops=el('div',box,null,'desk-actions')
      const review=async change=>{
        if(change==='reject'&&!reason.value.trim()){reason.focus();throw Error('请先写退回原因')}
        await api('manage/profile',{id:p.id,version:p.version,change,reason:reason.value})
        await dashboard('profiles')
        await drawWall()
        say(change==='approve'?'头像和昵称已公开。':'资料已退回。')
      }
      action(ops,'通过资料',()=>review('approve'),'desk-primary')
      action(ops,'退回资料',()=>review('reject'))
    }
    pager(page,list.hasMore,n=>dashboard('profiles',n))
  }
  return {home,moderation,author}
}
