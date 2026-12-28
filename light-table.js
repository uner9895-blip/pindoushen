// Re-use the relief shader. Cover pixels are for display only. They must
// never enter an editor, the project store or a parts list.
export function lightTable(shelf){
  const motion=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)')
  const ring=document.createElement('span'),glass=document.createElement('canvas')
  ring.className='beadLens';ring.setAttribute('aria-hidden','true');ring.append(glass)
  let active,loaded,engine,pending,pointer,raf,failed=false
  const stop=()=>{
    active=null;loaded=null;pointer=null;ring.remove()
    cancelAnimationFrame(raf);raf=0
  }
  function paint(){
    raf=0
    if(loaded!==active||!pointer||!active?.isConnected||!engine||!motion.matches)return
    const bounds=active.getBoundingClientRect(),img=active.querySelector('img')
    const scale=Math.min(bounds.width/img.naturalWidth,bounds.height/img.naturalHeight)
    const W=+active.dataset.columns,H=+active.dataset.rows
    const x=pointer.x-bounds.x,y=pointer.y-bounds.y
    const u=(x-bounds.width/2)/(img.naturalWidth*scale)+.5
    const v=(y-bounds.height/2)/(img.naturalHeight*scale)+.5
    if(!bounds.width||u<0||u>1||v<0||v>1){ring.remove();return}
    if(!ring.isConnected)active.append(ring)
    const side=ring.offsetWidth/2
    const clamp=(n,d)=>Math.max(side+3,Math.min(d-side-3,n))
    ring.style.transform='translate3d('+(clamp(x,bounds.width)-side)+'px,'+(clamp(y,bounds.height)-side)+'px,0)'
    const tilt=.14+.29*v
    // Match the picked top face rather than the middle of the cylinder.
    engine.draw({x:u*W,y:v*H+.435*Math.tan(tilt),bead:glass.clientWidth/8.3,
      tilt,angle:(u-.5)*.16,night:true},true)
  }
  const ask=()=>{if(!raf&&pointer)raf=requestAnimationFrame(paint)}
  async function show(link){
    const img=link.querySelector('img'),w=+link.dataset.columns,h=+link.dataset.rows
    if(!(w>0&&h>0&&w<=1040&&h<=1040))return
    try{
      pending??=import('./relief.js')
      const [mod]=await Promise.all([pending,img.decode()])
      if(link!==active||!link.isConnected||!motion.matches||!link.closest('.plate'))return
      if(img.naturalWidth*h!==img.naturalHeight*w)return
      const c=document.createElement('canvas');c.width=w;c.height=h
      const ctx=c.getContext('2d')
      ctx.imageSmoothingEnabled=false;ctx.drawImage(img,0,0,w,h)
      engine??=mod.previewLens(glass,ask)
      loaded=link
      engine.upload(w,h,ctx.getImageData(0,0,w,h).data)
      ask()
    }catch(e){
      if(link!==active)return
      if(!img.naturalWidth){stop();return}
      failed=true;stop()
    }
  }
  shelf.addEventListener('pointermove',e=>{
    if(failed||e.pointerType!=='mouse'||!motion.matches)return
    const next=e.target.closest('.plate .peek')
    if(next!==active){
      stop()
      if(next){active=next;show(next)}
    }
    if(next){
      pointer={x:e.clientX,y:e.clientY}
      if(ring.isConnected||active===loaded)ask()
    }
  },{passive:true})
  shelf.addEventListener('pointerleave',stop)
  motion.addEventListener('change',stop)
  window.addEventListener('scroll',stop,{passive:true})
  window.addEventListener('pagehide',()=>{stop();engine?.close();engine=null})
  glass.addEventListener('webglcontextlost',()=>{failed=true;stop()})
  document.addEventListener('pointermove',e=>{
    if(!motion.matches||e.pointerType!=='mouse')return
    const b=e.target.closest('#bench:has(.bnHub)')
    if(!b)return
    b.style.setProperty('--stream-x',((.5-e.clientX/innerWidth)*16)+'px')
    b.style.setProperty('--stream-y',((.5-e.clientY/innerHeight)*12)+'px')
  },{passive:true})
}
