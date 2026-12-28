// Paint only while the pointer is active. A short pool of transparent tiles
// avoids allocating a full-screen surface and leaves the precision tools alone.
export function plum(){
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const mouse=matchMedia('(any-pointer: fine)')
  const btn=document.createElement('button')
  btn.type='button';btn.id='plumToggle'
  btn.innerHTML='<svg aria-hidden="true" viewBox="-16 -16 32 32">'+Array.from({length:5},(_,i)=>'<path transform="rotate('+i*72+')" d="M0-2C-12-8-4-18 0-13C5-18 12-8 0-2Z"/>').join('')+'<circle r="2"/></svg>'
  document.querySelector('#siteHead nav').insertBefore(btn,document.getElementById('go'))
  let allowed=true
  try{allowed=localStorage.getItem('pds-petals')!=='off'}catch{}
  let last=null,index=0
  const pool=[]
  function clear(){
    last=null
    for(const c of pool){c.getAnimations().forEach(a=>a.cancel());c.hidden=true}
  }
  function refresh(){
    clear()
    btn.hidden=motion.matches||!mouse.matches
    btn.setAttribute('aria-pressed',String(allowed))
    btn.title=allowed?'关闭鼠标梅花':'开启鼠标梅花'
    btn.setAttribute('aria-label',btn.title)
  }
  btn.onclick=()=>{allowed=!allowed;refresh();try{localStorage.setItem('pds-petals',allowed?'on':'off')}catch{}}
  function blossom(i){
    const cv=document.createElement('canvas')
    cv.width=cv.height=96;cv.className='plumTrace';cv.setAttribute('aria-hidden','true')
    const g=cv.getContext('2d')
    g.translate(48,48)
    const paint=g.createRadialGradient(0,0,5,0,0,39)
    paint.addColorStop(0,'#710f32');paint.addColorStop(.45,i%3?'#c03b53':'#dd6d77');paint.addColorStop(1,i%3?'#ffab9c':'#fff6e6')
    g.fillStyle=paint;g.lineWidth=1;g.strokeStyle='#ffe6ceab'
    for(let j=0;j<5;j++){
      g.rotate(2*Math.PI/5);g.save();g.scale(.94,.88+Math.sin(i+j)*.1)
      g.beginPath();g.moveTo(0,1);g.bezierCurveTo(-17,-10,-26,-42,-2,-38)
      g.bezierCurveTo(21,-45,23,-19,0,1);g.fill();g.stroke();g.restore()
    }
    g.strokeStyle='#ffe7af';g.fillStyle='#ffdc8c'
    for(let j=0;j<11;j++){
      const r=7+(i+j*7)%10
      g.rotate(Math.PI*2/11);g.beginPath();g.moveTo(0,-2);g.lineTo(0,-r);g.stroke()
      g.beginPath();g.arc(0,-r,1.7,0,Math.PI*2);g.fill()
    }
    document.body.append(cv);return cv
  }
  window.addEventListener('pointermove',e=>{
    if(!allowed||btn.hidden||e.pointerType!=='mouse'||e.buttons||document.hidden)return
    const x=e.clientX,y=e.clientY,t=performance.now()
    if(last&&(t-last.t<65||Math.hypot(x-last.x,y-last.y)<52))return
    if(e.target.closest?.('dialog,input,select,a,button,[data-tool]')||document.querySelector('dialog[open]'))return
    const tile=index++%8
    const cv=pool[tile]??(pool[tile]=blossom(tile))
    cv.getAnimations().forEach(a=>a.cancel());cv.hidden=false
    const d=(last?Math.sign(x-last.x):1)*11, angle=tile*47, scale=.38+(tile*7%5)*.075
    last={x,y,t}
    cv.style.left=x-18+'px';cv.style.top=y-18+'px'
    const a=cv.animate([
      {opacity:0,transform:'rotate('+angle+'deg) scale(.08)'},
      {opacity:.88,transform:'translate('+(-d)+'px,5px) rotate('+(angle+20)+'deg) scale('+scale+')',offset:.23},
      {opacity:0,transform:'translate('+(-1.6*d)+'px,34px) rotate('+(angle+73)+'deg) scale(.28)'}
    ],{duration:780,easing:'ease-out'})
    a.onfinish=()=>{if(!cv.getAnimations().length)cv.hidden=true}
  },{passive:true})
  mouse.addEventListener('change',refresh);motion.addEventListener('change',refresh)
  window.addEventListener('hashchange',clear);document.addEventListener('visibilitychange',clear)
  refresh()
}
