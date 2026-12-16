export function cropping({desk,read,cut}){
  const dialog=document.createElement('dialog')
  dialog.id='cropArea';dialog.setAttribute('aria-labelledby','cropLabel')
  dialog.innerHTML=`<div class="mk-caption"><h2 id="cropLabel">裁剪图纸</h2><button data-back>取消</button></div>
  <p>拖动四边或四角，框内可移动。保留的每格沿用原色号。</p>
  <div class="crop-preview"><canvas aria-label="拖动选框裁掉不需要的部分"></canvas></div>
  <div class="clip-shape"><button data-r="all">全图</button><button data-r="1:1">1∶1</button><button data-r="3:4">3∶4</button><button data-r="4:3">4∶3</button><button data-r="9:16">9∶16</button><button data-view></button></div>
  <div class="clip-pad">${['左','上','右','下'].map(n=>'<label>'+n+'裁<input type="number" min="0" step="1" inputmode="numeric" value="0" aria-label="'+n+'侧裁去格数"></label>').join('')}</div>
  <div class="mk-caption"><strong role="status"></strong><button class="primary" id="doCut">应用裁剪</button></div>`
  desk.append(dialog)
  const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d')
  const fields=[...dialog.querySelectorAll('input')],msg=dialog.querySelector('strong')
  const ok=dialog.querySelector('#doCut'),view=dialog.querySelector('[data-view]')
  let state,w,h,drag,scale,ox,oy,box,showPhoto,refs
  const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
  const rect=()=>[box[0],box[1],w-box[0]-box[2],h-box[1]-box[3]]
  function render(){
    const width=canvas.clientWidth,height=canvas.clientHeight
    if(!state||!width||!height)return
    const dpr=Math.min(2,devicePixelRatio||1)
    canvas.width=width*dpr;canvas.height=height*dpr;ctx.scale(dpr,dpr)
    scale=Math.min((width-32)/w,(height-32)/h)
    ox=(width-w*scale)/2;oy=(height-h*scale)/2
    const [x,y,c,r]=rect(),a=ox+x*scale,b=oy+y*scale,u=c*scale,v=r*scale
    if(showPhoto){
      const f=state.area
      ctx.drawImage(state.bitmap,f.x,f.y,f.width,f.height,ox,oy,w*scale,h*scale)
    }else{
      const sw=document.createElement('canvas')
      sw.width=w;sw.height=h
      const p=sw.getContext('2d')
      state.rows.forEach((row,j)=>row.forEach((id,i)=>{p.fillStyle=id===null?'#fff':refs.get(id);p.fillRect(i,j,1,1)}))
      ctx.imageSmoothingEnabled=false;ctx.drawImage(sw,ox,oy,w*scale,h*scale)
    }
    ctx.fillStyle='#08151cc2';ctx.beginPath();ctx.rect(0,0,width,height);ctx.rect(a,b,u,v);ctx.fill('evenodd')
    ctx.strokeStyle='#ffffff66';ctx.beginPath()
    for(const q of [1/3,2/3]){
      ctx.moveTo(a+u*q,b);ctx.lineTo(a+u*q,b+v)
      ctx.moveTo(a,b+v*q);ctx.lineTo(a+u,b+v*q)
    }
    ctx.stroke();ctx.strokeStyle='#ffdb94';ctx.lineWidth=2;ctx.strokeRect(a,b,u,v)
    ctx.fillStyle='white'
    for(const dx of [0,.5,1])for(const dy of [0,.5,1]){
      if(dx===.5&&dy===.5)continue
      ctx.fillRect(a+u*dx-4,b+v*dy-4,8,8)
    }
    view.hidden=!state.bitmap;view.textContent=showPhoto?'看图纸':'看原图'
    if(fields.some((f,i)=>f.valueAsNumber!==box[i])){msg.textContent='请至少保留一格';ok.disabled=true;return}
    msg.textContent='保留 '+c+' × '+r+' 格';ok.disabled=false
  }
  function set(next){box=next;fields.forEach((f,i)=>{f.value=box[i]});render()}
  fields.forEach(f=>f.oninput=()=>{
    const next=fields.map(n=>n.valueAsNumber)
    if(next.some(n=>!Number.isInteger(n)||n<0)||next[0]+next[2]>=w||next[1]+next[3]>=h){
      msg.textContent='请至少保留一格';ok.disabled=true;return
    }
    box=next;render()
  })
  const relative=e=>{
    const r=canvas.getBoundingClientRect()
    return [(e.clientX-r.left-ox)/scale,(e.clientY-r.top-oy)/scale]
  }
  canvas.onpointerdown=e=>{
    if(drag||!e.isPrimary)return
    const [x,y]=relative(e),[l,t,c,r]=rect(),d=18/scale
    const edge=(v,f,len)=>Math.min(Math.abs(v-f),Math.abs(v-f-len))>d?0:v<f+len/2?-1:1
    const dx=edge(x,l,c),dy=edge(y,t,r)
    drag={x,y,box,dx,dy,id:e.pointerId}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return
    const [x,y]=relative(e),dx=Math.round(x-drag.x),dy=Math.round(y-drag.y)
    let [l,t,r,b]=drag.box
    if(!drag.dx&&!drag.dy){
      const a=clamp(dx,-l,r),v=clamp(dy,-t,b)
      set([l+a,t+v,r-a,b-v]);return
    }
    if(drag.dx<0)l=clamp(l+dx,0,w-r-1)
    if(drag.dx>0)r=clamp(r-dx,0,w-l-1)
    if(drag.dy<0)t=clamp(t+dy,0,h-b-1)
    if(drag.dy>0)b=clamp(b-dy,0,h-t-1)
    set([l,t,r,b])
  }
  canvas.onlostpointercapture=()=>{drag=null}
  for(const button of dialog.querySelectorAll('[data-r]'))button.onclick=()=>{
    if(button.dataset.r==='all')return set([0,0,0,0])
    const [x,y]=button.dataset.r.split(':').map(Number)
    const k=Math.floor(Math.min(w/x,h/y))
    if(!k){msg.textContent='当前图纸太小，无法按此比例裁剪';return}
    const l=w-k*x,t=h-k*y
    set([Math.floor(l/2),Math.floor(t/2),Math.ceil(l/2),Math.ceil(t/2)])
  }
  view.onclick=()=>{showPhoto=!showPhoto;render()}
  dialog.querySelector('[data-back]').onclick=()=>dialog.close()
  dialog.onclose=()=>{drag=null;state=null;canvas.width=1;canvas.height=1}
  ok.onclick=()=>{cut(...rect());dialog.close()}
  new ResizeObserver(render).observe(canvas)
  return ()=>{
    state=read();if(!state)return;h=state.rows.length;w=state.rows[0].length
    refs=new Map(state.palette.map(c=>[c.code,c.previewHEX]))
    showPhoto=!!state.bitmap
    dialog.showModal();set([0,0,0,0])
  }
}
