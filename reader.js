// The review buffer never becomes a draft until all unresolved cells have an explicit decision.
export function chartReader({desk,palette,acceptCodes},afterImport){
  const modal=document.createElement('dialog')
  modal.id='chartReader';modal.className='studioLab';modal.setAttribute('aria-label','识别色号图')
  modal.innerHTML=`<header><strong>识别色号图</strong><span>本机识别 · 试用</span><button id="crClose">取消</button></header>
  <div class="labLayout">
  <div><div class="labStage"><canvas id="crMap" hidden aria-label="点选格子或框选网格"></canvas><div id="crEmpty">选一张印有色号和格线的高清图。<br>普通照片请用「照片转图」。</div></div>
  <div class="labBar"><button id="crChoose">选择色号图</button><input type="file" hidden id="crFile" accept="image/jpeg,image/png,image/webp">
  <button id="crBox" disabled>手动框选</button><button id="crAll" disabled>整张图片</button></div></div>
  <section><output id="crStatus" role="status">支持正拍、清晰的 PNG、JPG、WebP，单图每边最多 208 格。暂不支持倾斜或透视照片。</output>
  <div id="crDims" hidden><label>列 <input id="crCols" type="number" min="1" max="208"></label><label>行 <input id="crRows" type="number" min="1" max="208"></label><button id="crRun">重新识别</button></div>
  <div id="crReview" hidden>
    <div class="crDetail"><canvas id="crSample" width="156" height="156"></canvas>
    <div><b id="crPos"></b><p id="crReason"></p><span id="crHints"></span></div></div>
    <div class="labBar"><input id="crCode" maxlength="8" placeholder="输入色号" aria-label="输入色号" list="crOptions" autocomplete="off"><datalist id="crOptions"></datalist>
    <button id="crSet">确认</button><button id="crVoid">空位</button></div>
    <label id="crGroupLabel" hidden><input id="crGroup" type="checkbox"> <span id="crGroupText"></span></label>
    <div class="labBar"><button id="crNext">下一待核</button><button id="crUndo">撤销核对</button><button id="crRedo">重做</button></div>
    <label><input type="checkbox" id="crCheck"> 已核对行列和色号，确认使用本室 313 色表</label>
    <button id="crApply" class="primary" disabled>载入制图室</button></div>
    <p id="crNote">原图留在本机。优先选高清 PNG，聊天缩图容易读不清。橙色待核格处理完才能载入。不同品牌请勿直接套用。</p>
  </section></div>`
  desk.append(modal)
  const q=id=>modal.querySelector('#cr'+id),field=q('File'),map=q('Map'),status=q('Status'),accept=q('Apply')
  const valid=new Set(palette.map(c=>c.code))
  q('Options').append(...palette.map(x=>new Option(x.code,x.code)))
  let bitmap,region,cells,index=0,group=[],past=[],next=[],name,worker,stamp=0,drag,selecting=false
  const unknown=c=>c.code===undefined
  const applied=()=>!!cells&&cells.every(c=>!unknown(c))
  function stop(){
    stamp++;worker?.terminate();worker=null
  }
  function redraw(box=region){
    if(!bitmap)return
    const g=map.getContext('2d'),sx=map.width/bitmap.width,sy=map.height/bitmap.height
    g.clearRect(0,0,map.width,map.height);g.drawImage(bitmap,0,0,map.width,map.height)
    if(!box)return
    const x=box.x*sx,y=box.y*sy,w=box.width*sx,h=box.height*sy
    g.lineWidth=3;g.strokeStyle='#fff';g.strokeRect(x,y,w,h)
    g.lineWidth=1.5;g.strokeStyle='#006262';g.strokeRect(x,y,w,h)
    if(!cells||selecting)return
    const a=w/box.cols,b=h/box.rows
    const rect=i=>[x+i%box.cols*a,y+Math.floor(i/box.cols)*b,a,b]
    g.fillStyle='#f09a236a'
    cells.forEach((c,i)=>{if(unknown(c))g.fillRect(...rect(i))})
    if(q('Group').checked){
      g.fillStyle='#00f2e3a8'
      for(const i of group)g.fillRect(...rect(i))
    }
    g.lineWidth=6;g.strokeStyle='white';g.strokeRect(...rect(index))
    g.lineWidth=3;g.strokeStyle='#eb3020';g.strokeRect(...rect(index))
  }
  function show(i){
    index=i
    const {x,y,width,height,cols,rows}=region,a=width/cols,b=height/rows
    const col=i%cols,row=Math.floor(i/cols),c=cells[i],pending=cells.filter(unknown).length
    status.textContent=cols+' 列 × '+rows+' 行　'+(cells.length-pending)+' 格有结果 · '+pending+' 格待核'
    const sample=q('Sample').getContext('2d')
    sample.clearRect(0,0,156,156);sample.imageSmoothingEnabled=false
    sample.drawImage(bitmap,x+col*a,y+row*b,a,b,0,0,156,156)
    q('Pos').textContent='行 '+(row+1)+' · 列 '+(col+1)
    q('Reason').textContent=unknown(c)?c.why:(c.manual?'已核对 ':'识别候选 ')+(c.code||'空位')
    q('Hints').textContent=c.hints?.length?'文字候选 '+c.hints.join(' / '):''
    q('Code').value=c.code||c.hints?.[0]||''
    group=[index]
    if(unknown(c)&&(c.group||c.blank)){
      group=[]
      cells.forEach((v,j)=>{
        if(unknown(v)&&(c.blank?v.why===c.why:v.group===c.group))group.push(j)
      })
    }
    q('GroupLabel').hidden=group.length<2
    q('GroupText').textContent='同时处理'+(c.blank?'同类无字格':'相同字形和底色')+'，共 '+group.length+' 格'
    q('Group').checked=false;q('Undo').disabled=!past.length;q('Redo').disabled=!next.length
    q('Next').disabled=!pending
    sync()
    redraw()
  }
  function advance(){
    let i=cells.findIndex((c,j)=>j>index&&unknown(c))
    if(i<0)i=cells.findIndex(unknown)
    show(i<0?index:i)
  }
  function edit(code){
    if(code!==null&&!valid.has(code)){
      status.textContent='色号不在本室 313 色表中。可输入 A6 等色号。';return
    }
    const selected=q('Group').checked?group:[index]
    if(selected.length>1&&!confirm('将高亮的 '+selected.length+' 格一起确认为「'+(code||'空位')+'」？可整组撤销。'))return
    const action=selected.map(i=>[i,cells[i],{code,manual:true}])
    for(const [i,,value] of action)cells[i]=value
    past.push(action);next=[];q('Check').checked=false;advance()
  }
  function replay(redo){
    const change=(redo?next:past).pop()
    if(!change)return
    for(const [i,old,value] of change)cells[i]=redo?value:old
    ;(redo?past:next).push(change)
    q('Check').checked=false;show(change[0][0])
  }
  function clear(){
    cells=null;past=[];next=[];group=[];q('Check').checked=false
    q('Review').hidden=true;accept.disabled=true
  }
  function canDiscard(){
    return !past.length||confirm('继续将放下这次手工核对的结果，当前画稿不会被改动。继续吗？')
  }
  function setSelect(on){
    selecting=on;drag=null;q('Box').setAttribute('aria-pressed',String(on))
    map.style.cursor=on?'crosshair':'pointer'
  }
  function controls(busy){
    for(const id of ['All','Box','Run','Rows','Cols'])q(id).disabled=busy||!bitmap
  }
  function failed(message){
    stop();status.textContent=message;controls(false);setSelect(true)
    if(bitmap){q('Dims').hidden=false;redraw()}
  }
  async function recognize(box){
    stop();clear();controls(true);setSelect(false)
    const id=stamp
    status.textContent='正在定位网格…'
    try{
      const copy=await createImageBitmap(bitmap)
      if(id!==stamp){copy.close();return}
      worker=new Worker(new URL('./digit-worker.js',import.meta.url),{type:'module'})
      worker.onerror=e=>{e.preventDefault();if(stamp===id)failed('识别组件不可用，请刷新重试。原画稿未动。')}
      worker.onmessage=({data})=>{
        if(id!==stamp)return
        if(data.error){if(data.frame)region=data.frame;failed(data.error);return}
        if(data.done){status.textContent='正在读色号 '+data.done+' / '+data.total+' 行';return}
        stop();controls(false)
        region=data.region;cells=data.cells
        q('Cols').value=region.cols;q('Rows').value=region.rows
        q('Dims').hidden=q('Review').hidden=false
        show(Math.max(0,cells.findIndex(unknown)))
      }
      worker.postMessage({bitmap:copy,box,palette},[copy])
    }catch(e){if(id===stamp)failed(e.message)}
  }
  function clean(){
    stop();clear();setSelect(false)
    bitmap?.close();bitmap=region=null
    map.width=map.height=1;map.hidden=true
    q('Empty').hidden=false;q('Dims').hidden=true;q('Cols').value=q('Rows').value=''
    controls(false)
  }
  field.onchange=async()=>{
    const file=field.files[0];field.value=''
    if(!file||!canDiscard())return
    clean()
    const id=stamp
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>36*1024*1024)throw Error('请选择 36 MiB 以内的 PNG、JPG 或 WebP')
      status.textContent='正在本机打开图片…'
      const original=await createImageBitmap(file)
      if(id!==stamp||!modal.open){original.close();return}
      if(original.width*original.height>64000000||Math.max(original.width,original.height)>12000){
        original.close();throw Error('图片过大，请裁去多余边框或使用分区图。')
      }
      bitmap=original
      name=file.name.replace(/\.[^.]+$/,'').slice(0,18).replace(/[\ud800-\udbff]$/,'')||'识别草稿'
      const ratio=Math.min(1,1400/Math.max(original.width,original.height))
      map.width=Math.max(1,Math.round(original.width*ratio));map.height=Math.max(1,Math.round(original.height*ratio))
      map.hidden=false;q('Empty').hidden=true;redraw()
      recognize(null)
    }catch(e){if(stamp===id)failed(e.message)}
  }
  q('Choose').onclick=()=>field.click()
  q('Box').onclick=()=>{
    setSelect(!selecting)
    if(selecting)status.textContent='从格子区左上角拖至右下角，排除坐标、图例和页眉。'
    else if(cells)show(index)
  }
  q('All').onclick=()=>{
    if(!canDiscard())return
    clear();setSelect(false)
    region={x:0,y:0,width:bitmap.width,height:bitmap.height};redraw()
    status.textContent='已选择整图，请输入列数和行数并重新识别。'
  }
  function point(e){
    const b=map.getBoundingClientRect()
    return [Math.round(Math.max(0,Math.min(1,(e.clientX-b.left)/b.width))*bitmap.width),
      Math.round(Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))*bitmap.height)]
  }
  function rect(e){
    const [x,y]=point(e),[l,t]=drag
    return {x:Math.min(l,x),y:Math.min(t,y),width:Math.abs(l-x),height:Math.abs(t-y)}
  }
  map.onpointerdown=e=>{
    if(!bitmap||worker||!e.isPrimary)return
    if(selecting){drag=point(e);map.setPointerCapture(e.pointerId);return}
    if(!region||!cells)return
    const [x,y]=point(e),{cols,rows,width,height}=region
    const i=Math.floor((x-region.x)/width*cols),j=Math.floor((y-region.y)/height*rows)
    if(i>=0&&i<cols&&j>=0&&j<rows)show(j*cols+i)
  }
  map.onpointermove=e=>{if(drag&&e.isPrimary)redraw(rect(e))}
  map.onpointercancel=()=>{drag=null;redraw()}
  map.onpointerup=e=>{
    if(!drag||!e.isPrimary)return
    const box=rect(e);drag=null
    if(box.width>=14&&box.height>=14&&canDiscard()){
      region=box;setSelect(false);clear()
      status.textContent='检查列数和行数，点「重新识别」。'
    }
    redraw()
  }
  q('Run').onclick=()=>{
    if(!region){status.textContent='请先手动框选网格或选择整张图片。';return}
    if(canDiscard())recognize({...region,cols:Number(q('Cols').value),rows:Number(q('Rows').value)})
  }
  const sync=()=>{
    const valid=region&&Number(q('Cols').value)===region.cols&&Number(q('Rows').value)===region.rows
    accept.disabled=!valid||!q('Check').checked||!applied()
    if(!valid&&cells)status.textContent='尺寸变化后请重新识别。'
  }
  q('Cols').oninput=q('Rows').oninput=()=>{q('Check').checked=false;sync()}
  q('Check').onchange=sync
  q('Group').onchange=()=>redraw()
  q('Next').onclick=advance
  q('Set').onclick=()=>edit(q('Code').value.trim().toUpperCase())
  q('Code').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();q('Set').click()}}
  q('Void').onclick=()=>edit(null)
  q('Undo').onclick=()=>replay(false)
  q('Redo').onclick=()=>replay(true)
  accept.onclick=()=>{
    sync()
    if(accept.disabled||!cells||!applied())return
    const {cols,rows}=region
    const matrix=Array.from({length:rows},(_,i)=>cells.slice(i*cols,i*cols+cols).map(c=>c.code))
    if(!matrix.some(r=>r.some(Boolean))){status.textContent='没有读到可用的色号，请检查选区。';return}
    try{
      if(acceptCodes(name,matrix,{bitmap,area:region})){
        bitmap=null;modal.close();afterImport()
      }
    }catch(e){status.textContent=e.message}
  }
  q('Close').onclick=()=>{if(canDiscard())modal.close()}
  modal.oncancel=e=>{if(!canDiscard())e.preventDefault()}
  modal.onclose=clean
  return ()=>{
    clean();status.textContent='单图每边 1–208 格。请用平直清晰的原图，识别后对照核对。'
    modal.showModal()
  }
}
