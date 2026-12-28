// Read the actual alpha plane in strips. A white pixel can be an intentional bead.
// A partially transparent edge will still be sampled by the existing converter.
export function alphaInfo(image){
  const {width:w,height:h}=image
  const tile=document.createElement('canvas')
  tile.width=Math.min(w,2048);tile.height=Math.min(h,256)
  const g=tile.getContext('2d',{willReadFrequently:true})
  let empty=0,partial=0
  for(let y=0;y<h;y+=tile.height)for(let x=0;x<w;x+=tile.width){
    const dx=Math.min(w-x,tile.width),dy=Math.min(h-y,tile.height)
    g.clearRect(0,0,dx,dy)
    g.drawImage(image,x,y,dx,dy,0,0,dx,dy)
    const a=g.getImageData(0,0,dx,dy).data
    for(let i=3;i<a.length;i+=4){
      if(a[i]===0)empty++
      else if(a[i]<255)partial++
    }
  }
  tile.width=tile.height=0
  return {empty,partial,total:w*h}
}

export function drawSwatchMap(canvas,rows,colors){
  const w=rows[0].length,h=rows.length
  canvas.width=w;canvas.height=h
  const g=canvas.getContext('2d'),pixels=g.createImageData(w,h)
  const rgb=new Map([...colors].map(([key,hex])=>[key,parseInt(hex.slice(1),16)]))
  let at=0
  for(const row of rows)for(const key of row){
    if(key){
      const v=rgb.get(key)
      pixels.data[at]=v>>16;pixels.data[at+1]=(v>>8)&255
      pixels.data[at+2]=v&255;pixels.data[at+3]=255
    }
    at+=4
  }
  g.putImageData(pixels,0,0)
}

// A separate view bookmark cannot change the matrix or commit completion.
export function readView(id,version){
  try{
    const entry=JSON.parse(localStorage.getItem('bead-view:1:'+id))
    if(entry?.version===version)return entry
  }catch{}
  return null
}

export function pinView(id,value){
  try{localStorage.setItem('bead-view:1:'+id,JSON.stringify(value));return true}
  catch{return false}
}

// Fixed size pieces retain their edge remainder. Never allocate a million
// <option>s for a wall. Geometry is addressed in global cells, not DOM order.
const valid=d=>Number.isInteger(d)&&d>=1&&d<=1040
export function layout(w,h,setting={}){
  const equally=[2,3,4].includes(setting?.equal)?setting.equal:0
  const width=valid(setting?.width)?setting.width:52,height=valid(setting?.height)?setting.height:52
  const cols=equally?Math.min(w,equally):Math.ceil(w/width)
  const rows=equally?Math.min(h,equally):Math.ceil(h/height)
  const count=cols*rows
  const split=(i,n,size,d)=>equally?Math.round(i*size/n):Math.min(size,i*d)
  const xs=Array.from({length:cols+1},(_,i)=>split(i,cols,w,width))
  const ys=Array.from({length:rows+1},(_,i)=>split(i,rows,h,height))
  function at(i){
    if(i===-1)return {id:'整图',index:-1,x:0,y:0,w,h}
    if(!Number.isInteger(i)||i<0||i>=count)return
    const col=i%cols,row=Math.floor(i/cols)
    let id=''
    for(let k=row+1;k;k=Math.floor((k-1)/26))id=String.fromCharCode(65+(k-1)%26)+id
    return {id:id+(col+1),index:i,x:xs[col],y:ys[row],w:xs[col+1]-xs[col],h:ys[row+1]-ys[row]}
  }
  function locate(x,y){
    if(!(x>=0&&x<w&&y>=0&&y<h))return
    return at((ys.findIndex(n=>n>y)-1)*cols+xs.findIndex(n=>n>x)-1)
  }
  return {cols,rows,count,xs,ys,at,locate,setting:{width,height,equal:equally},
    title:equally?'均分 '+cols+'×'+rows:width+'×'+height+' 格'}
}

export function duration(ms){
  const s=Math.floor(ms/1000)
  return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,'0')).join(':')
}

// Visible work time only. One writer per work, never touch the task transaction.
// A navigation or background transition flushes the partial interval.
export function workClock(id,button,complete){
  const key='bead-time:1:'+id,read=()=>{
    try{const v=Number(localStorage.getItem(key));return Number.isSafeInteger(v)&&v>0?v:0}
    catch{return 0}
  }
  let saved=read(),start=null,manual=false,finished=complete,closed=false,owner,token=0,failed=false,waiting=false
  const total=()=>saved+(start===null?0:Math.max(0,performance.now()-start))
  function render(){
    const status=failed?'本次计时':waiting?'另页计时':finished?'已拼完':manual?'继续':'暂停'
    button.querySelector('time').textContent=duration(total())
    button.querySelector('span').textContent=status
    button.dataset.state=start===null?'paused':'running'
    button.title=failed?'浏览器未能保存用时':waiting?'同一图纸只在一个窗口计时':finished?'全图已完成，计时已停':manual?'点此继续计时':'拼豆用时 · 切到后台会暂停，点此手动暂停'
    button.disabled=finished||waiting
    button.setAttribute('aria-label',button.title+' '+duration(total()))
  }
  function flush(stop){
    if(start!==null){
      saved=Math.floor(total())
      try{localStorage.setItem(key,String(saved));failed=false}catch{failed=true}
      start=stop?null:performance.now()
    }
  }
  function suspend(){
    token++;flush(true);owner?.();owner=null;waiting=false;render()
  }
  function resume(){
    if(closed||manual||finished||document.hidden||start!==null||waiting)return
    const t=++token
    function begin(){
      if(t!==token||closed||document.hidden)return
      waiting=false
      saved=failed?Math.max(saved,read()):read()
      start=performance.now();render()
    }
    if(!navigator.locks){begin();return}
    waiting=true;render()
    navigator.locks.request(key,async()=>{
      if(t!==token||closed||document.hidden)return
      begin()
      await new Promise(resolve=>{owner=resolve})
    }).catch(()=>{if(t===token)begin()})
  }
  const check=()=>document.hidden?suspend():resume()
  const timer=setInterval(()=>{
    if(start!==null&&performance.now()-start>=5000)flush(false)
    if(waiting)saved=read()
    render()
  },500)
  button.onclick=()=>{manual=!manual;if(manual)suspend();else resume()}
  document.addEventListener('visibilitychange',check)
  window.addEventListener('pagehide',suspend)
  window.addEventListener('pageshow',check)
  render();resume()
  return {done(value){
    if(finished===value)return
    finished=value;if(value)suspend();else resume()
  },close(){
    closed=true;suspend();clearInterval(timer)
    document.removeEventListener('visibilitychange',check)
    window.removeEventListener('pagehide',suspend)
    window.removeEventListener('pageshow',check)
  }}
}
