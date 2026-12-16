// Scene and bead study share the exact same viewport crop, including on rotation.
export function valley() {
  const image=document.getElementById('dawn'),layer=document.getElementById('tapestry')
  const hero=document.getElementById('valley'),toggle=document.getElementById('weave')
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  let pinned=null,raf=0,needsPaint=true,ratio=-1
  function paint(){
    const w=image.clientWidth,h=image.clientHeight
    if(!image.naturalWidth||!w||!h)return
    const cols=w>720?130:64,rows=Math.round(cols*h/w)
    const sample=document.createElement('canvas')
    sample.width=cols;sample.height=rows
    const s=sample.getContext('2d')
    const k=Math.max(cols/image.naturalWidth,rows/image.naturalHeight)
    const a=k*image.naturalWidth,b=k*image.naturalHeight
    s.drawImage(image,(cols-a)/2,(rows-b)/2,a,b)
    const data=s.getImageData(0,0,cols,rows).data
    layer.width=cols*12;layer.height=rows*12
    const g=layer.getContext('2d')
    g.fillStyle='#101b22';g.fillRect(0,0,layer.width,layer.height)
    for(let i=0;i<cols*rows;i++){
      const x=(i%cols)*12+6,y=Math.floor(i/cols)*12+6
      const dot=(r,fill,dy=0)=>{g.fillStyle=fill;g.beginPath();g.arc(x,y+dy,r,0,2*Math.PI);g.fill()}
      dot(5.94,'rgb('+data.slice(i*4,i*4+3).join(',')+')')
      dot(2.65,'#101a2260',.5);dot(2.1,'#0c1821ad')
      g.lineWidth=.8;g.strokeStyle='#fff5d63f';g.beginPath();g.arc(x,y,4.8,3.7,5.05);g.stroke()
    }
    layer.hidden=false
    needsPaint=false
  }
  function update(){
    raf=0
    if(hero.hidden||document.querySelector('#maker[open]'))return
    const t=reduce.matches?0:Math.max(0,Math.min(1,scrollY/Math.max(1,hero.offsetHeight-image.clientHeight)))
    if(pinned!==null&&Math.abs(t-ratio)>.04)pinned=null
    if(pinned===null)ratio=t
    const amount=pinned??t
    if(amount>0&&needsPaint)paint()
    layer.style.opacity=amount
    toggle.setAttribute('aria-pressed',String(amount>.5))
    toggle.querySelector('span').textContent=amount>.5?'看山水原景':'看山水化作拼豆'
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(update)}
  image.addEventListener('load',()=>{needsPaint=true;schedule()})
  new ResizeObserver(()=>{needsPaint=true;schedule()}).observe(image)
  toggle.onclick=()=>{pinned=(pinned??ratio)>.5?0:1;update()}
  document.getElementById('toWorks').onclick=()=>document.getElementById('gallery').scrollIntoView({behavior:reduce.matches?'instant':'smooth'})
  window.addEventListener('scroll',schedule,{passive:true})
  window.addEventListener('hashchange',schedule)
  schedule()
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
