import {flight} from './flight.js?ink1'

// One sticky scene with native scrolling. The source crop is also the texture
// for the cylinder pass, so the gold rim never drifts across the fish.
export function valley(){
  const el=id=>document.getElementById(id)
  const hero=el('valley'),image=el('dawn'),layer=el('tapestry'),toggle=el('weave')
  const next=el('beyond'),script=hero.querySelector('.script'),counter=el('sceneIndex')
  const scene=hero.querySelector('.scene'),header=el('siteHead')
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const clamp=t=>Math.max(0,Math.min(1,t))
  function smooth(a,b,t){const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
  let raf=0,position=0,last=-1,previous=0,manual=null,dirty=true,engine=null
  let mx=0,my=0,px=0,py=0,lastWidth=0,measured=0,slow=0,forced=false
  let fx=.6,fy=.3,light=0,shine=0
  // Playing the tour moves the native scrollbar. A wheel, touch, scroll
  // key or change of page immediately hands the scrollbar back to the visitor.
  const play=el('journey')
  let playing=0
  function finish(){
    if(!playing)return
    cancelAnimationFrame(playing)
    playing=0
    play.removeAttribute('data-playing')
    play.setAttribute('aria-label','播放从锦鲤到图纸的动画')
    play.querySelector('span').textContent='播放'
  }
  play.onclick=()=>{
    if(playing){finish();return}
    if(reduce.matches||hero.hidden)return
    const travel=hero.offsetHeight-scene.offsetHeight
    const origin=scrollY/travel
    const replay=origin>.96
    const points=[[0,0],[2500,.271],[3200,.273],[6000,.54],[6800,.55],[11100,1]]
    let offset=0
    if(!replay)for(let i=1;i<points.length;i++){
      const [t,y]=points[i],[t0,y0]=points[i-1]
      if(y>=origin){offset=t0+(t-t0)*Math.max(0,(origin-y0)/(y-y0));break}
    }
    const rewind=replay?1800:0
    const start=performance.now()
    const frame=now=>{
      if(hero.hidden||reduce.matches||document.hidden||el('maker')?.open){finish();return}
      const time=Math.max(0,now-start)
      const t=Math.min(11100,time+offset-rewind)
      let y=origin
      if(t<0)y=origin*(1-smooth(0,rewind,time))
      else for(let i=1;i<points.length;i++){
        const [t1,y1]=points[i],[t0,y0]=points[i-1]
        if(t<=t1){y=y0+(y1-y0)*(t-t0)/(t1-t0);break}
      }
      window.scrollTo({top:Math.round(travel*y),behavior:'instant'})
      if(t>=11100)finish()
      else playing=requestAnimationFrame(frame)
    }
    shine=0
    play.dataset.playing='true'
    play.setAttribute('aria-label','暂停动画')
    play.querySelector('span').textContent='暂停'
    playing=requestAnimationFrame(frame)
  }
  for(const event of ['wheel','touchmove','resize','hashchange','pagehide'])window.addEventListener(event,finish,{passive:true})
  window.addEventListener('pointerdown',e=>{if(!play.contains(e.target))finish()},{passive:true})
  window.addEventListener('keydown',e=>{
    if(play.contains(e.target)&&(e.code==='Space'||e.key==='Enter'))return
    if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End','Escape',' ','Tab'].includes(e.key))finish()
  })
  document.addEventListener('visibilitychange',finish)
  function renderStudy(frame){
    const board=document.createElement('canvas')
    board.width=frame.width*9;board.height=frame.height*9
    const ctx=board.getContext('2d')
    ctx.fillStyle='#0c1924';ctx.fillRect(0,0,board.width,board.height)
    for(let n=0;n<frame.width*frame.height;n++){
      const x=(n%frame.width)*9+4.5,y=Math.floor(n/frame.width)*9+4.5
      ctx.fillStyle='rgb('+frame.data.subarray(n*4,n*4+3).join(',')+')'
      ctx.beginPath();ctx.arc(x,y,4.48,0,Math.PI*2);ctx.arc(x,y,1.75,0,Math.PI*2);ctx.fill('evenodd')
    }
    return {url:board.toDataURL('image/webp',.88)}
  }
  function prepare(){
    const iw=image.naturalWidth,ih=image.naturalHeight,w=layer.clientWidth,h=layer.clientHeight
    if(!iw||!w||!h)return false
    const pass=hero.winter?.grid(w,h)
    if(hero.winter&&!pass)return false
    const portrait=iw<ih,tile=Math.max(5.5,Math.min(11,w/145))
    const cols=Math.max(40,Math.round(w/tile)),rows=Math.max(20,Math.round(h/tile))
    const sample=document.createElement('canvas')
    sample.width=cols;sample.height=rows
    const ctx=sample.getContext('2d')
    const k=Math.max(image.clientWidth/iw,image.clientHeight/ih)
    const width=k*iw*cols/w,height=k*ih*rows/h
    const [anchorX,anchorY]=getComputedStyle(image).objectPosition.split(' ').map(v=>parseFloat(v)/100)
    const left=(cols-width)*anchorX,top=((image.clientHeight-ih*k)*anchorY+image.parentElement.offsetTop)*rows/h
    ctx.fillStyle='#0a1a29';ctx.fillRect(0,0,cols,rows)
    ctx.imageSmoothingQuality='high';ctx.drawImage(image,left,top,width,height)
    const frame=pass?.frame||ctx.getImageData(0,0,cols,rows)
    const cx=Math.floor(left+width*(portrait?.49:.604)),cy=Math.floor(top+height*(portrait?.315:.295))
    if(!engine&&!forced)try{engine=flight(layer)}catch(e){console.warn('保留平面拼豆效果',e.message)}
    if(engine?.set&&!forced){
      engine.set(frame,pass?.cx??cx,pass?.cy??cy)
      layer.dataset.surface='volume'
    }else{
      const flat=renderStudy(frame)
      engine={draw(t){layer.style.opacity=smooth(0,.25,t)*(1-smooth(.55,.79,t))}}
      layer.style.backgroundImage='url('+flat.url+')';layer.style.backgroundSize='100% 100%'
      layer.dataset.surface='flat'
    }
    lastWidth=w;dirty=false
    return true
  }
  function wake(){if(!raf)raf=requestAnimationFrame(update)}
  function update(now){
    raf=0
    const paused=hero.hidden||document.querySelector('#maker[open],#bench[open]')
    if(paused){hero.winter?.rest(true);last=-1;previous=0;light=shine=0;return}
    const h=scene.offsetHeight,travel=Math.max(1,hero.offsetHeight-h)
    const target=manual??(reduce.matches?0:clamp(scrollY/travel))
    const dt=previous?Math.min(80,now-previous):48
    previous=now
    if(reduce.matches||last<0||scrollY>travel+1)position=target
    const delta=target-position
    position+=delta*(1-Math.exp(-dt/57))
    if(Math.abs(delta)<.001)position=target
    const t=position,spin=t>.22&&t<.82
    if(!spin)px=py=0
    const dx=spin&&!reduce.matches?px+2.75*yaw:0,dy=spin&&!reduce.matches?py+2.5*pitch:0
    mx+=(dx-mx)*.22;my+=(dy-my)*.22
    scene.classList.toggle('orbit',spin&&!!engine?.set&&!reduce.matches)
    if(reduce.matches||t>.21)shine=0
    light+=(shine-light)*.24
    if(Math.abs(light-shine)<.008)light=shine
    const moving=t!==target||light!==shine||Math.abs(mx-dx)+Math.abs(my-dy)>.015
    if(moving&&last>=0&&measured>0&&dt>53&&++slow===4)engine?.soften?.()
    // Only render the 3D surface while it is in view.
    hero.winter?.rest(t>.001||light>0||reduce.matches)
    const visible=(t<.93||next.hidden)&&(t>.002||light>0)
    layer.hidden=!visible
    if(visible){
      if(layer.clientWidth!==lastWidth)dirty=true
      if((!dirty||prepare())&&engine){
        engine.draw(next.hidden?Math.min(t,.49):t,mx,my,moving,fx,fy,light);measured++
      }
    }
    const text=1-smooth(.058,.219,t),arrive=smooth(.66,.80,t)
    hero.style.setProperty('--story',String(t))
    hero.style.setProperty('--open',String(text))
    hero.style.setProperty('--land',String(1-smooth(.22,.34,t)))
    hero.style.setProperty('--arrive',String(arrive))
    hero.style.setProperty('--reveal',String(smooth(.811,.967,t)))
    hero.style.setProperty('--words',String(smooth(.878,.973,t)))
    header.classList.toggle('passage',t>.12&&t<.91)
    hero.style.setProperty('--frame',String(1.27-.27*smooth(.73,.98,t)))
    script.inert=t>.19;next.inert=t<.922
    header.classList.toggle('browsing',scrollY>travel+h*.92)
    const part=t<.235?'01':t<.78?'02':'03'
    counter.textContent=part
    toggle.setAttribute('aria-pressed',String(t>.18))
    toggle.querySelector('span').textContent=t>.18?'回到原画':'看拼豆效果'
    last=t
    if(moving)wake()
    else{previous=0;slow=0}
  }
  layer.addEventListener('webglcontextlost',e=>{
    e.preventDefault();forced=dirty=true;engine=null;wake()
  })
  const resize=()=>{dirty=true;wake()}
  new ResizeObserver(resize).observe(image)
  new MutationObserver(wake).observe(next,{attributes:true,attributeFilter:['hidden']})
  image.addEventListener('load',resize)
  el('firstPlate').addEventListener('load',resize)
  el('range')?.addEventListener('load',resize)
  new MutationObserver(wake).observe(document.body,{childList:true})
  document.addEventListener('close',wake,true)
  new MutationObserver(wake).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
  window.addEventListener('scroll',()=>{if(scrollY>0)manual=null;wake()},{passive:true})
  window.addEventListener('hashchange',wake)
  reduce.addEventListener('change',()=>{manual=null;last=-1;wake()})
  // The photograph and its highlights stay on a single plane. Once the
  // bead pass is visible drag rotates the 3D surface, without hijacking scrolling.
  let hold=null,yaw=0,pitch=0
  const bound=v=>Math.max(-1,Math.min(1,v))
  function camera(){
    hero.look={x:yaw,y:pitch}
    wake()
  }
  scene.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='mouse'||e.button!==0||reduce.matches||e.target.closest('button,a,input')||position>.82)return
    if(!hero.winter&&position<.21)return
    e.preventDefault();finish()
    hold={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}
    scene.setPointerCapture(e.pointerId);scene.classList.add('gripping')
  })
  scene.addEventListener('lostpointercapture',()=>{hold=null;scene.classList.remove('gripping')})
  scene.addEventListener('dblclick',e=>{
    if(e.target.closest('button,a,input'))return
    yaw=pitch=px=py=0;camera()
  })
  scene.addEventListener('pointermove',e=>{
    if(hold&&hold.id===e.pointerId){
      yaw=bound(hold.yaw+(e.clientX-hold.x)*3.2/innerWidth)
      pitch=bound(hold.pitch+(e.clientY-hold.y)*2.8/innerHeight)
      camera();return
    }
    if(e.pointerType!=='mouse'||reduce.matches||playing||engine&&!engine.set)return
    if(position<.21){
      if(hero.winter)return
      const x=e.clientX/innerWidth,y=e.clientY/innerHeight
      const ok=innerWidth>innerHeight&&x>.435&&y>.12&&y<.69
      if(ok){fx=x;fy=y}
      if(ok||shine){shine=ok?.88:0;wake()}
      return
    }
    if(position>.82)return
    px=e.clientX/innerWidth*2-1;py=e.clientY/innerHeight*2-1;wake()
  })
  scene.addEventListener('pointerleave',()=>{px=py=shine=0;wake()})
  new MutationObserver(()=>{
    if(hero.hidden){manual=null;shine=0}
    wake()
  }).observe(hero,{attributes:true,attributeFilter:['hidden']})
  // A repeated click on an already active home link must also rewind.
  for(const a of header.querySelectorAll('a[href="#home"]'))a.onclick=e=>{
    if(location.hash!=='#home'||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
    e.preventDefault();manual=null;shine=0;wake()
    window.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'})
  }
  toggle.onclick=()=>{
    const t=position>.18?0:.296
    if(reduce.matches){manual=t;wake()}
    else window.scrollTo({top:t*(hero.offsetHeight-scene.offsetHeight),behavior:'smooth'})
  }
  el('toWorks').onclick=()=>el('gallery').scrollIntoView({behavior:reduce.matches?'instant':'smooth'})
  wake()
}

// Original 24-unit line icons. Keep the text and actual tool buttons for touch and accessibility.
export function tools(){
  const paths={
    pen:'M4 20l1-5L17 3l4 4L9 19z M14 6l4 4 M5 15l4 4',
    eraser:'M8 20l-6-6 11-11 8 8-9 9H8z M7 9l8 8 M12 20h10',
    pick:'M15 6l3-3q3-2 3 3l-3 3 M12 5l7 7 M13 7L4 16l-1 5 5-1 9-9 M8 13h6',
    fill:'M5 3l10 10 M10 5L2 13l8 8 9-9-8-8 M4 12h14 M20 16q-5 6 0 6t0-6',
    line:'M6 18L18 6 M7 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M21 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    rect:'M3 5h18v14H3z',
    ellipse:'M22 12a10 8 0 1 1-20 0 10 8 0 1 1 20 0',
    move:'M12 2v20 M9 5l3-3 3 3 M9 19l3 3 3-3 M2 12h20 M5 9l-3 3 3 3 M19 9l3 3-3 3'
  }
  for(const b of document.querySelectorAll('#maker [data-tool]')){
    const line=paths[b.dataset.tool]
    if(line)b.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+line+'"/></svg>')
  }
  document.querySelector('#mk-back').textContent='图纸馆'
  const strip=document.querySelector('.mk-in')
  const hint=strip.querySelector('#mk-parameters p')
  const note=strip.querySelector('.mk-note')
  const help=document.createElement('details')
  help.className='deskTips'; help.innerHTML='<summary>调图说明与隐私</summary>'
  strip.append(help);help.append(hint,note)
  const label=strip.querySelector('#mk-speed').closest('label')
  const time=document.createElement('details')
  time.className='deskTips';time.innerHTML='<summary>估算拼豆工时</summary>'
  help.before(time);time.append(label,strip.querySelector('#mk-hours'))
}
