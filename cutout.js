// Background selection is a separate mask. Accepting it makes one reversible edit.
function pick(a,i){
  return [a[4*i],a[4*i+1],a[4*i+2]]
}
function borderColor(data,w,h){
  const counts=new Map()
  function add(i){
    if(data[4*i+3]<144)return
    const sample=pick(data,i),key=sample.map(c=>c>>5).join(',')
    const bucket=counts.get(key)||[0,0,0,0]
    for(let k=0;k<3;k++)bucket[k]+=sample[k]
    bucket[3]++;counts.set(key,bucket)
  }
  for(let x=0;x<w;x++){add(x);add(x+(h-1)*w)}
  for(let y=1;y<h-1;y++){add(y*w);add(y*w+w-1)}
  const most=[...counts.values()].sort((a,b)=>b[3]-a[3])[0]
  if(!most||most[3]<(w+h)*.42)return null
  return most.slice(0,3).map(n=>n/most[3])
}
function selectBackground(data,w,h,radius,seed){
  const mask=new Uint8Array(w*h),queue=new Uint32Array(w*h)
  const fromEdge=seed===null,color=fromEdge?borderColor(data,w,h):pick(data,seed)
  let count=0
  if(!color)return mask
  const [r,g,b]=color
  function visit(i){
    if(mask[i])return
    const k=4*i
    if(data[k+3]>=144&&(data[k]-r)**2+(data[k+1]-g)**2+(data[k+2]-b)**2>radius*radius)return
    mask[i]=1;queue[count++]=i
  }
  if(fromEdge){
    for(let i=0;i<w;i++){visit(i);visit((h-1)*w+i)}
    for(let i=1;i<h-1;i++){visit(w*i);visit(w*i+w-1)}
  }else visit(seed)
  for(let j=0;j<count;j++){
    const i=queue[j]
    if(i%w)visit(i-1)
    if(i%w!==w-1)visit(i+1)
    if(i>=w)visit(i-w)
    if(i+ w<w*h)visit(i+w)
  }
  return mask
}
export function cutout({desk,read,cutBackground}){
  const modal=document.createElement('dialog')
  modal.id='cutout';modal.className='studioLab';modal.setAttribute('aria-label','抠图')
  modal.innerHTML=`<header><strong>抠图</strong><span>背景变空位，保留主体的原色号</span><button id="cutCancel">取消</button></header>
    <div class="labLayout"><div class="labStage"><canvas id="cutCanvas" aria-label="抠图预览"></canvas></div>
    <section><div class="labBar"><button id="cutAuto">自动去背景</button><button id="cutIslets" title="只移除与主体断开的细小部分，斜角接触也算相连">去碎点 ≤ 8 格</button><button id="cutReset">恢复原图</button></div>
    <p>先从边缘找背景。背景杂乱时，点一下要去掉的地方，调节范围。相同颜色被轮廓隔开时不会一起去掉。</p>
    <div class="labBar"><button data-cut="pick">点背景</button><button data-cut="erase">擦除</button><button data-cut="restore">补回</button></div>
    <label>相近色范围 <input id="cutTolerance" type="range" min="0" max="180" value="24"><output id="cutValue"></output></label>
    <label>笔刷大小 <input id="cutWidth" type="range" min="1" max="41" step="2" value="5"><output id="cutSize"></output></label>
    <div class="labBar"><button id="cutUndo">撤一步</button><button id="cutRedo">重做</button><button id="cutSource">看原图</button></div>
    <p>棋盘格表示空位。按图纸格子抠图，底图和原始照片保持不变。</p>
    <output role="status" id="cutStatus"></output>
    <button id="cutApply" class="primary">应用到图纸</button></section></div>`
  desk.append(modal)
  const q=id=>modal.querySelector('#cut'+id),canvas=q('Canvas'),c=canvas.getContext('2d',{willReadFrequently:true})
  const bounds=new ResizeObserver(([entry])=>{
    if(!modal.open)return
    const stage=entry.contentRect
    canvas.style.width=Math.min(stage.width,stage.height*w/h)+'px'
  })
  bounds.observe(canvas.parentElement)
  let w,h,rgba,base,mask,before,after,range,showSource,mode,last,action
  function setMode(next){
    mode=next
    for(const b of modal.querySelectorAll('[data-cut]'))b.setAttribute('aria-pressed',String(b.dataset.cut===mode))
    canvas.style.cursor=mode==='pick'?'crosshair':mode==='erase'?'cell':'copy'
  }
  function draw(){
    const result=new ImageData(new Uint8ClampedArray(showSource?rgba:base),w,h)
    let all=0,n=0
    for(let i=0;i<mask.length;i++)if(base[i*4+3]){
      all++
      if(mask[i]){n++;if(!showSource)result.data[i*4+3]=0}
    }
    c.putImageData(result,0,0)
    q('Source').textContent=showSource?'看抠图':'看原图'
    q('Undo').disabled=!before.length;q('Redo').disabled=!after.length
    q('Apply').disabled=!n||n===all
    q('Status').textContent=!n?'未选中背景。可点背景或用擦除笔。':n===all?'已选中整幅图，请减小范围或用补回笔。':'去掉 '+n.toLocaleString('zh-CN')+' 颗 · 保留 '+(all-n).toLocaleString('zh-CN')+' 颗'
    q('Value').textContent=range.value;q('Size').textContent=q('Width').value+' 格'
  }
  function snapshot(){
    before.push(mask.slice())
    if(before.length>20)before.shift()
    after=[];showSource=false;action=null
  }
  function seed(i){
    snapshot()
    if(i===null)mask.fill(0)
    action={i,base:mask.slice()};recalculate()
  }
  function recalculate(){
    if(action){
      const picked=selectBackground(rgba,w,h,Number(range.value),action.i)
      for(let i=0;i<mask.length;i++)mask[i]=picked[i]||action.base[i]
    }
    draw()
  }
  function at(e){
    const r=canvas.getBoundingClientRect()
    return [Math.min(w-1,Math.max(0,Math.floor(w*(e.clientX-r.left)/r.width))),Math.min(h-1,Math.max(0,Math.floor(h*(e.clientY-r.top)/r.height)))]
  }
  function stamp([x,y]){
    const radius=(Number(q('Width').value)-1)/2
    for(let j=Math.max(0,y-radius);j<=Math.min(h-1,y+radius);j++)
      for(let i=Math.max(0,x-radius);i<=Math.min(w-1,x+radius);i++)
        if((i-x)**2+(j-y)**2<=(radius+.25)**2)mask[j*w+i]=mode==='erase'?1:0
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return
    const [x,y]=at(e)
    if(mode==='pick')return seed(y*w+x)
    snapshot();canvas.setPointerCapture(e.pointerId);last=[x,y];stamp(last);draw()
  }
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId)||!last)return
    const [x,y]=at(e),[a,b]=last,steps=Math.max(Math.abs(x-a),Math.abs(y-b))
    if(!steps)return
    for(let i=1;i<=steps;i++)stamp([Math.round(a+(x-a)*i/steps),Math.round(b+(y-b)*i/steps)])
    last=[x,y];draw()
  }
  canvas.onlostpointercapture=()=>{last=null}
  for(const b of modal.querySelectorAll('[data-cut]'))b.onclick=()=>setMode(b.dataset.cut)
  q('Auto').onclick=()=>{setMode('pick');seed(null)}
  q('Islets').onclick=()=>{
    const checked=new Uint8Array(w*h),queue=new Uint32Array(w*h)
    let removed=0
    for(let k=0;k<mask.length;k++){
      if(checked[k]||mask[k]||!base[k*4+3])continue
      let end=1
      checked[k]=1;queue[0]=k
      for(let cursor=0;cursor<end;cursor++){
        const i=queue[cursor],x=i%w
        for(let row=i-w;row<=i+w;row+=w){
          if(row<0||row>=w*h)continue
          for(let j=x?row-1:row;j<=row+(x<w-1?1:0);j++){
            if(!checked[j]&&!mask[j]&&base[j*4+3]){
              checked[j]=1;queue[end++]=j
            }
          }
        }
      }
      if(end<=8){
        if(!removed)snapshot()
        for(let i=0;i<end;i++)mask[queue[i]]=1
        removed+=end
      }
    }
    showSource=false
    draw()
    if(removed)q('Status').textContent+='。本次去掉 '+removed+' 颗，请检查文字和装饰，可撤一步。'
    else q('Status').textContent+='。没有独立的小碎点。'
  }
  q('Source').onclick=()=>{showSource=!showSource;draw()}
  q('Reset').onclick=()=>{snapshot();mask.fill(0);draw()}
  q('Undo').onclick=()=>{if(before.length){action=null;after.push(mask);mask=before.pop();showSource=false;draw()}}
  q('Redo').onclick=()=>{if(after.length){action=null;before.push(mask);mask=after.pop();showSource=false;draw()}}
  q('Cancel').onclick=()=>modal.close()
  q('Apply').onclick=()=>{cutBackground(mask,w,h);modal.close()}
  range=q('Tolerance');range.oninput=recalculate
  q('Width').oninput=draw
  modal.onclose=()=>{last=action=mask=before=after=rgba=base=null;canvas.width=canvas.height=1}
  return ()=>{
    const data=read()
    if(!data)return
    const {rows,bitmap,area,palette}=data
    canvas.style.width='auto'
    canvas.width=w=rows[0].length;canvas.height=h=rows.length
    const colors=new Map(palette.map(p=>[p.code,parseInt(p.previewHEX.slice(1),16)]))
    base=new Uint8ClampedArray(w*h*4)
    let k=0
    for(const row of rows)for(const id of row){
      const color=colors.get(id)
      base[k++]=color>>>16;base[k++]=(color>>8)&255;base[k++]=color&255;base[k++]=id===null?0:255
    }
    if(bitmap&&area){
      c.drawImage(bitmap,area.x,area.y,area.width,area.height,0,0,w,h)
      rgba=c.getImageData(0,0,w,h).data
    }else rgba=base
    mask=new Uint8Array(w*h);before=[];after=[];range.value=24
    setMode('pick');seed(null);modal.showModal()
  }
}
