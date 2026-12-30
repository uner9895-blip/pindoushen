// Winter is an opt-in local presentation. The original is a separate,
// rigid image plane. No morphing, facial animation or changes to the sheet.
const byId=id=>document.getElementById(id)
const hero=byId('valley'),stage=hero.querySelector('.scene')
const subject=byId('frame'),sky=byId('range'),cover=byId('firstPlate')
const canvas=byId('snowfield'),ctx=canvas.getContext('2d')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let width=0,height=0,raf=0,age=0,last=0,paused=true,px=0,py=0,mx=0,my=0
let seed=1541
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const flakes=Array.from({length:87},(_,i)=>({
  x:rand(),y:rand(),z:i<10?.92:.1+rand()*.61,shift:rand()*6.28,
  hue:rand()>.82?'255,225,189':'224,240,255'
}))
// Two depths of wind over the mountain. The cloud texture is made once,
// at low resolution. The idle loop just moves its position and opacity.
function haze(){
  const c=document.createElement('canvas'),w=c.width=480,h=c.height=140
  const g=c.getContext('2d'),field=new Float32Array(w*h)
  const fade=t=>t*t*(3-2*t)
  for(let n=3;n<160;n*=2){
    const lines=Math.floor(n*.62)+3
    const noise=Float32Array.from({length:(n+1)*(lines+1)},rand)
    for(let y=0;y<h;y++){
      const yy=y*lines/h,vy=fade(yy%1)
      for(let x=0;x<w;x++){
        const xx=x*n/w,vx=fade(xx%1),k=Math.floor(yy)*(n+1)+Math.floor(xx)
        const a=noise[k]*(1-vx)+noise[k+1]*vx,b=noise[k+n+1]*(1-vx)+noise[k+n+2]*vx
        field[y*w+x]+=(a*(1-vy)+b*vy-.5)*Math.pow(n/3,-.68)
      }
    }
  }
  const im=g.createImageData(w,h)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=j*w+i
    const veil=Math.pow(Math.sin(i/w*Math.PI)*Math.sin(j/h*Math.PI),1.75)
    im.data.set([180,197,227,Math.min(240,Math.max(0,(field[k]+.29)*218))*veil],4*k)
  }
  g.putImageData(im,0,0)
  return c
}
const mist=haze()
function resize(){
  width=stage.clientWidth;height=stage.clientHeight
  if(!width||!height)return
  const ratio=Math.min(1.3,devicePixelRatio,Math.sqrt(1500000/(width*height)))
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
  ctx.setTransform(ratio,0,0,ratio,0,0)
  if(paused)pose()
}
function pose(){
  const t=age
  // Bounded, slow, common optical axis with a slight difference in parallax.
  const step=reduced.matches?0:(1-Math.cos(t*.203))*.5
  const focus=1+step*.044
  const a=reduced.matches?0:mx*7,b=reduced.matches?0:my*5
  subject.style.transform='translate3d('+a+'px,'+b+'px,0) scale('+focus+')'
  sky.style.transform='translate3d('+(a*.21)+'px,'+(b*.2)+'px,0) scale('+(1.012+step*.011)+')'
}
function draw(now){
  raf=0
  if(paused||document.hidden||reduced.matches||hero.hidden||byId('maker')?.open||byId('bench')?.open){last=0;return}
  raf=requestAnimationFrame(draw)
  if(last&&now-last<31)return
  age+=last?Math.min(75,now-last)/1000:0
  last=now
  mx+=(px+(hero.look?.x||0)*1.25-mx)*.082;my+=(py+(hero.look?.y||0)*1.4-my)*.082
  pose()
  const w=width,h=height,t=age
  ctx.clearRect(0,0,w,h)
  ctx.globalAlpha=.45
  ctx.drawImage(mist,w*(-.33+.2*Math.sin(.13*t)),h*(.42+.045*Math.sin(.33*t)),w*1.13,h*.56)
  ctx.globalAlpha=.33
  ctx.drawImage(mist,w*(.39+.19*Math.cos(.16*t)),h*.68,w*.84,h*.39)
  ctx.globalAlpha=1
  const wind=16*Math.sin(t*.39)
  const budget=Math.min(flakes.length,Math.round(w*h/14500)+17)
  for(let i=0;i<budget;i++){
    const {x,y,z,shift,hue}=flakes[i]
    const near=z>.84
    const u=((x-(.008+.023*z)*t+1)%1+1)%1
    const v=(y+t*(.016+.049*z))%1
    const ax=u*(w+80)-40+(wind+15*Math.sin(t*.7+shift)+mx*17)*z
    const ay=v*(h+70)-35+8*z*Math.cos(shift+t*.55)
    const a=(.28+.15*Math.sin(t*1.22+shift))*(.24+z)
    const r=near?3.6+Math.sin(shift)*1.45:.28+z*1.28
    if(near){
      const gra=ctx.createRadialGradient(ax,ay,0,ax,ay,r*1.55)
      gra.addColorStop(0,'rgba('+hue+','+(a*.56)+')');gra.addColorStop(1,'rgba('+hue+',0)')
      ctx.fillStyle=gra;ctx.fillRect(ax-2*r,ay-2*r,4*r,4*r)
    }else{
      ctx.fillStyle='rgba('+hue+','+a+')'
      ctx.beginPath();ctx.ellipse(ax,ay,r,r*1.24,.64,0,Math.PI*2);ctx.fill()
    }
  }
}
function rest(stop){
  const next=stop||document.hidden||hero.hidden||reduced.matches
  if(next===paused&&(paused||raf)&&!reduced.matches)return
  paused=next
  subject.classList.toggle('locked',paused)
  cancelAnimationFrame(raf);raf=0;last=0
  if(!paused)raf=requestAnimationFrame(draw)
  else if(reduced.matches){ctx.clearRect(0,0,width,height);pose()}
}
// The visible samples of the 104-square proof, never a second quantization
// of the photograph. The snow leopard's eye is at column 91, row 53 in this public cover.
function grid(w,h){
  if(!cover.naturalWidth||!sky.naturalWidth||cover.alt!=='驯雪')return null
  const a=stage.getBoundingClientRect(),s=subject.getBoundingClientRect()
  const step=s.width/104,c=Math.max(1,Math.round(w/step)),r=Math.max(1,Math.round(h/step))
  const x=Math.round((s.left-a.left)*c/w),y=Math.round((s.top-a.top)*r/h)
  const card=document.createElement('canvas')
  card.width=c;card.height=r
  const g=card.getContext('2d')
  const k=Math.max(w/sky.naturalWidth,h/sky.naturalHeight)
  g.drawImage(sky,0,0,sky.naturalWidth*k*c/w,sky.naturalHeight*k*r/h)
  const back=g.getImageData(0,0,c,r)
  g.imageSmoothingEnabled=false
  g.drawImage(cover,x,y,104,104)
  const frame=g.getImageData(0,0,c,r)
  for(let j=0;j<r;j++)for(let i=0;i<c;i++){
    const blend=w>h?Math.min(1,Math.max(0,(i-x)/20)):Math.min(1,Math.max(0,(y+104-j)/18))
    if(blend===1)continue
    for(let p=4*(j*c+i),l=p+3;p<l;p++)frame.data[p]=Math.round(frame.data[p]*blend+back.data[p]*(1-blend))
  }
  return {frame,cx:Math.min(c-1,x+90),cy:Math.min(r-1,y+52)}
}
hero.winter={rest,grid}
stage.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&!paused){px=.5-e.clientX/width;py=.5-e.clientY/height}
},{passive:true})
stage.addEventListener('pointerleave',()=>{px=py=0})
function sync(){rest(scrollY>1||byId('maker')?.open===true)}
document.addEventListener('visibilitychange',sync)
window.addEventListener('pageshow',sync)
reduced.addEventListener('change',sync)
new ResizeObserver(resize).observe(stage)
resize()
sync()
