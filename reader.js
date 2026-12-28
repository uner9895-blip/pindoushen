import {pendingGroups,reviewSheet,reviewKey,corrections} from './review-queue.js'
import {parsePattern} from './intake.js'
import {verifiedPlate} from './edition.js'
// The review buffer never becomes a draft until all unresolved cells have an explicit decision.
export function chartReader({desk,palette,fingerprint,acceptCodes,importPhoto,assembly=false},afterImport){
  const destination=assembly?'拼豆台':'制图室'
  const modal=document.createElement('dialog')
  modal.id='chartReader';modal.className='studioLab';modal.setAttribute('aria-label','识别色号图')
  modal.innerHTML=`<header><strong>识别色号图</strong><span>本机识别 · 试用</span><button id="crClose">取消</button></header>
  <div class="labLayout">
  <div><div class="labStage"><canvas id="crMap" hidden aria-label="点选格子或框选网格"></canvas><div id="crEmpty">拖入或粘贴色号图，也可选择 ZIP、JSON、CSV。<br>文件含逐格数据时直接读取，无需识字。</div></div>
  <div class="labBar"><button id="crChoose">选择图纸</button><input type="file" hidden id="crFile" accept="image/jpeg,image/png,image/webp,.zip,.csv,.json">
  <button id="crBox" disabled>手动框选</button><button id="crAll" disabled>整张图片</button><button id="crPhoto" hidden>这张是照片，改用转图</button></div></div>
  <section><output id="crStatus" role="status"></output>
  <div id="crData" hidden><p id="crDataNote"></p><label id="crDataConfirm"><input type="checkbox" id="crDataCheck"> 确认使用本室 313 色表</label><button id="crDirection" hidden></button><button class="primary" id="crDataOpen">载入</button></div>
  <div id="crDims" hidden><label>列 <input id="crCols" type="number" min="1" max="208"></label><label>行 <input id="crRows" type="number" min="1" max="208"></label><button id="crRun">重新识别</button></div>
  <div id="crReview" hidden>
    <div id="crResume" hidden><span id="crRestoreInfo"></span><div class="labBar"><button id="crContinue">接着核对</button><button id="crRestart">重新核对</button></div></div>
    <div id="crQueue"><strong id="crCount"></strong><button type="button" id="crBatch" hidden></button><button id="crBlanks" hidden>核对无字格</button></div>
    <div id="crSheet" hidden>
      <p id="crSheetNote"></p>
      <div class="labBar"><button id="crSelectPage">选中本页</button><button id="crPrevPage">上一页</button><span id="crPage"></span><button id="crNextPage">下一页</button></div>
      <div id="crTiles"></div>
      <div class="labBar"><button id="crCommit" class="primary">确认所选</button><button id="crCancelBatch">取消</button></div>
    </div>
    <div id="crSingle">
    <div class="crDetail"><canvas id="crSample" width="156" height="156" aria-label="当前格原图"></canvas>
    <div><b id="crPos"></b><p id="crReason"></p></div></div>
    <div id="crHints"></div>
    <label id="crGroupLabel" hidden><input id="crGroup" type="checkbox"> <span id="crGroupText"></span></label>
    <div id="crExamples"></div>
    <div class="labBar"><input id="crCode" maxlength="8" placeholder="输入色号" aria-label="输入色号" list="crOptions" autocomplete="off"><datalist id="crOptions"></datalist>
    <button id="crSet">确认</button><button id="crVoid">空位</button></div>
    <div class="labBar"><button id="crNext">跳过这组</button><button id="crUndo">撤销核对</button><button id="crRedo">重做</button></div>
    </div>
    <div id="crSaved" role="status"></div>
    <label><input type="checkbox" id="crCheck"> 已核对行列和色号，确认使用本室 313 色表</label>
    <button id="crApply" class="primary" disabled>载入制图室</button></div>
    <p id="crNote">橙色格待核，青色格将一起修改。点原图可单独纠正。白底可能是白豆，请看清再留空。</p>
  </section></div>`
  // The two workspaces coexist in one document. Only mount the active
  // reader so labels, file pickers and datalists never resolve to a hidden twin.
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
    if(!q('Sheet').hidden||q('Group').checked){
      g.fillStyle='#00f2e3a8'
      for(const i of q('Sheet').hidden?group:batchSelection)g.fillRect(...rect(i))
    }
    if(!q('Sheet').hidden)return
    g.lineWidth=6;g.strokeStyle='white';g.strokeRect(...rect(index))
    g.lineWidth=3;g.strokeStyle='#eb3020';g.strokeRect(...rect(index))
  }
  let sourceFile,groups=[],journal,manualOnly=false,ready=false
  let batchSelection=[]
  const sheet=reviewSheet(q,()=>show(index),commit,indices=>{batchSelection=indices;redraw()})
  const sized=()=>region&&Number(q('Cols').value)===region.cols&&Number(q('Rows').value)===region.rows
  const canEdit=()=>!!cells&&ready&&sized()&&!selecting&&q('Resume').hidden
  function drawCrop(i,size){
    const {x,y,width,height,cols,rows}=region,a=width/cols,b=height/rows
    const sample=document.createElement('canvas')
    sample.width=sample.height=size
    const g=sample.getContext('2d')
    g.imageSmoothingEnabled=false
    g.drawImage(bitmap,x+i%cols*a,y+Math.floor(i/cols)*b,a,b,0,0,size,size)
    return sample
  }
  function prepare(){
    groups=pendingGroups(cells)
    const left=groups.reduce((n,g)=>n+g.members.length,0)
    const easy=groups.filter(g=>g.suggestion).length
    q('Count').textContent=!left?'没有待核格':left===groups.length?left+' 格需要判断':left+' 格只需核对 '+groups.length+' 组'
    q('Batch').dataset.count=easy?String(easy):''
    q('Batch').textContent='看建议 · '+easy+' 组'
    q('Batch').hidden=!easy
    const blanks=groups.filter(g=>g.blank).length
    q('Blanks').hidden=blanks<2
    q('Blanks').textContent='核对无字格 · '+blanks+' 组'
  }
  function hints(c){
    const host=q('Hints');host.replaceChildren()
    if(!unknown(c))return
    const hint=(label,code)=>{
      const b=document.createElement('button')
      b.type='button';b.textContent=label+' '+code
      b.onclick=()=>{q('Code').value=code;sync();q('Code').focus()}
      host.append(b)
    }
    if(c.swatch&&c.hints?.[0]===c.swatch)hint('字样和底色像',c.swatch)
    else{
      if(c.hints?.length)hint('字样像',c.hints[0])
      if(c.swatch)hint(c.exactTone?'底色同':'底色近',c.swatch)
    }
    if(c.hints?.[1]&&c.hints[1]!==c.swatch)hint('也可能',c.hints[1])
  }
  function buttons(){
    const n=q('Group').checked?group.length:1
    q('Set').textContent=n===1?'确认':'确认 '+n+' 格'
    q('Void').textContent=n===1?'空位':n+' 格留空'
    q('Void').classList.toggle('primary',!!cells[index].blank)
    q('Set').classList.toggle('primary',!cells[index].blank&&unknown(cells[index]))
  }
  function show(i,one=false){
    sheet.close()
    index=i
    const {cols,rows}=region,c=cells[i],pending=cells.filter(unknown).length
    status.textContent=cols+' 列 × '+rows+' 行　'+(cells.length-pending)+' 格有结果 · '+pending+' 格待核'
    q('Sample').getContext('2d').clearRect(0,0,156,156)
    q('Sample').getContext('2d').drawImage(drawCrop(i,156),0,0)
    q('Pos').textContent='行 '+(Math.floor(i/cols)+1)+' · 列 '+(i%cols+1)
    q('Reason').textContent=unknown(c)?c.why:(c.manual?'已核对 ':c.matched?'原图匹配 ':'识别候选 ')+(c.code||'空位')
    if(unknown(c)&&c.hints?.length&&c.swatch&&c.swatch!==c.hints[0])q('Reason').textContent='字样和底色对不上，请看原图再选'
    hints(c)
    q('Code').value=c.code||c.suggestion||''
    group=unknown(c)?groups.find(g=>g.members.includes(i))?.members||[i]:[i]
    q('GroupLabel').hidden=group.length<2
    q('GroupText').textContent='这 '+group.length+' 格的图案相同，一起修改'
    q('Group').checked=!one&&!manualOnly&&group.length>1
    q('Examples').replaceChildren()
    if(group.length>1)for(const j of new Set([group[0],group[Math.floor(group.length/2)],group.at(-1)])){
      const b=document.createElement('button')
      b.type='button';b.append(drawCrop(j,60),document.createTextNode((Math.floor(j/cols)+1)+'行 '+(j%cols+1)+'列'))
      b.title='查看该位置';b.onclick=()=>show(j);q('Examples').append(b)
    }
    buttons();sync();redraw()
  }
  function advance(){
    const rank=groups.findIndex(g=>g.members.includes(index))
    show(groups.length?groups[(rank+1)%groups.length].members[0]:index)
  }
  function startReview(){
    prepare();show(groups[0]?.members[0]??0)
    if(journal?.saved.length){
      q('RestoreInfo').textContent='本机存有这张图的 '+journal.saved.length+' 格修改。'
      q('Resume').hidden=false;sync()
    }
  }
  q('Continue').onclick=()=>{
    if(!journal?.saved.length||!sized())return
    q('Resume').hidden=true
    commit(journal.saved.map(([i,,c])=>[i,c.code]))
  }
  q('Restart').onclick=()=>{
    if(!sized())return
    q('Resume').hidden=true;show(index)
    q('Saved').textContent='本次修改后，将更新这张原图的暂存记录。'
  }
  q('Batch').onclick=()=>{if(canEdit()){sheet.open(groups,drawCrop);sync()}}
  q('Blanks').onclick=()=>{if(canEdit()){sheet.open(groups,drawCrop,true);sync()}}
  function commit(entries){
    if(!canEdit()||!entries.length)return
    const action=entries.map(([i,code])=>[i,cells[i],{code,manual:true}])
    if(action.some(([,old,c])=>!old||!(c.code===null||valid.has(c.code))))return
    for(const [i,,value] of action)cells[i]=value
    past.push(action);next=[];q('Check').checked=false
    q('Saved').textContent=journal?.save()||''
    prepare();show(groups[0]?.members[0]??action[0][0])
  }
  function edit(code){
    if(!canEdit())return
    if(code!==null&&!valid.has(code)){
      status.textContent='请选择或输入 313 色表中的编号，如 A6。';return
    }
    const selected=q('Group').checked?group:[index]
    if(!code&&selected.length>1&&!cells[index].blank&&!confirm('这些格子可能有编号，仍将选中的 '+selected.length+' 格留空？'))return
    commit(selected.map(i=>[i,code]))
  }
  function replay(redo){
    if(!canEdit())return
    const change=(redo?next:past).pop()
    if(!change)return
    for(const [i,old,value] of change)cells[i]=redo?value:old
    ;(redo?past:next).push(change)
    q('Saved').textContent=journal?.save()||''
    q('Check').checked=false;prepare();show(change[0][0])
  }
  function clear(){
    cells=null;past=[];next=[];group=[];q('Check').checked=false
    q('Review').hidden=true;accept.disabled=true
    journal=null;ready=false;groups=[];sheet.close();q('Saved').textContent=''
    q('Resume').hidden=true;q('Group').checked=false
  }
  function canDiscard(){
    return !past.length||confirm('要离开当前核对吗？如已暂存，可重新选择同一原图继续。当前画稿不变。')
  }
  function setSelect(on){
    selecting=on;drag=null;q('Box').setAttribute('aria-pressed',String(on))
    map.style.cursor=on?'crosshair':'pointer'
    sync()
  }
  function controls(busy){
    for(const id of ['All','Box','Run','Rows','Cols'])q(id).disabled=busy||!bitmap
  }
  function failed(message){
    stop();status.textContent=message;controls(false);setSelect(true)
    if(bitmap){q('Dims').hidden=false;redraw()}
  }
  async function recognize(box,shelfSize){
    stop();clear();controls(true);setSelect(false)
    const id=stamp
    status.textContent='正在定位网格…'
    try{
      const source=sourceFile
      const copy=await createImageBitmap(bitmap)
      if(id!==stamp){copy.close();return}
      worker=new Worker(new URL('./digit-worker.js',import.meta.url),{type:'module'})
      worker.onerror=e=>{e.preventDefault();if(stamp===id)failed('识别组件不可用，请刷新重试。原画稿未动。')}
      worker.onmessage=async({data})=>{
        if(id!==stamp)return
        if(data.done){status.textContent='正在读色号 '+data.done+' / '+data.total+' 行';return}
        if(shelfSize&&/^\d+x\d+$/.test(shelfSize)){
          const [cols,rows]=shelfSize.split('x').map(Number)
          if(data.error||cols!==data.region?.cols||rows!==data.region?.rows){
            region=null
            q('Cols').value=cols;q('Rows').value=rows
            failed('已带入 '+cols+' 列 × '+rows+' 行。没找到完整网格，请沿格子区左上角拖到右下角，再点重新识别。')
            return
          }
        }
        if(data.error){if(data.frame)region=data.frame;failed(data.error);return}
        worker.terminate();worker=null
        status.textContent='正在整理重复的格子…'
        const key=await reviewKey(source,data.region,palette).catch(()=>'')
        if(stamp!==id)return
        stop();controls(false)
        region=data.region;cells=data.cells
        journal=corrections(key,cells,valid);ready=true
        q('Cols').value=region.cols;q('Rows').value=region.rows
        q('Dims').hidden=q('Review').hidden=false
        startReview()
      }
      worker.postMessage({bitmap:copy,box,palette},[copy])
    }catch(e){if(id===stamp)failed(e.message)}
  }
  function clean(){
    stop();clear();setSelect(false)
    bitmap?.close();bitmap=region=null
    map.width=map.height=1;map.hidden=true
    direct=null;sourceFile=null;manualOnly=false;q('Direction').onclick=null
    map.classList.remove('dataMap');q('Photo').hidden=q('Data').hidden=true
    q('Note').hidden=false
    q('Check').parentElement.lastChild.textContent=' 已核对行列和色号，确认使用本室 313 色表'
    q('Note').textContent='橙色格待核，青色格一起修改。点击原图可单独纠正。白底可能是白豆，请看清再留空。'
    q('Empty').hidden=false;q('Dims').hidden=true;q('Cols').value=q('Rows').value=''
    controls(false)
  }
  let direct=null
  async function loadData(file,id){
    status.textContent='正在读取文件中的逐格数据…'
    const parsed=await parsePattern(file,{colors:palette,fingerprint})
    if(id!==stamp||!modal.open)return
    presentData(parsed,parsed.alternate)
  }
  function presentData(parsed,alternate){
    q('Direction').hidden=!alternate
    q('Direction').textContent=parsed.direction==='mirror'?'改用正向':'改用镜像'
    q('Direction').onclick=alternate?()=>presentData(alternate,parsed):null
    const {grid:{name:title,rows},count,unbound,direction}=parsed
    name=title.slice(0,18).replace(/[\ud800-\udbff]$/,'')
    if(direction==='mirror'&&!name.endsWith('镜像'))name=name.slice(0,13)+' · 镜像'
    direct=rows
    const w=rows[0].length,h=rows.length,colors=new Map(palette.map(c=>[c.code,c.previewHEX]))
    const g=map.getContext('2d')
    map.width=w;map.height=h
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const c=rows[y][x];if(!c)continue
      g.fillStyle=colors.get(c);g.fillRect(x,y,1,1)
    }
    map.hidden=q('Data').hidden=false;map.classList.add('dataMap');q('Empty').hidden=true
    status.textContent=title+' · '+w+' × '+h+' 格 · '+count+' 颗 · '+(w*h-count)+' 空位'
    q('DataNote').textContent=unbound?'CSV 没有记录色板。请先核对色号，其他品牌不能直接套用。':'文件已包含逐格色号，原码和空位直接读取。'
    q('DataConfirm').hidden=!unbound
    q('DataCheck').checked=false;q('DataOpen').disabled=!!unbound
  }
  q('DataCheck').onchange=()=>{q('DataOpen').disabled=!q('DataCheck').checked}
  q('DataOpen').onclick=()=>{
    if(!direct||!q('DataConfirm').hidden&&!q('DataCheck').checked)return
    try{if(acceptCodes(name,direct)){modal.close();afterImport()}}
    catch(e){status.textContent=e.message}
  }
  q('DataOpen').textContent='载入'+destination
  modal.addEventListener('paste',e=>{
    const f=e.clipboardData?.files?.[0];if(!f||!modal.open)return
    e.preventDefault();e.stopPropagation();read(f)
  })
  modal.ondragover=e=>{e.preventDefault();e.stopPropagation()}
  modal.ondrop=e=>{e.preventDefault();e.stopPropagation();read(e.dataTransfer.files[0])}
  q('Photo').onclick=async()=>{
    if(!sourceFile||!importPhoto||!canDiscard())return
    const source=sourceFile
    try{
      q('Photo').disabled=true
      if(await importPhoto(source,()=>modal.open&&sourceFile===source)&&sourceFile===source)modal.close()
    }catch(e){if(sourceFile===source)status.textContent=e.message}
    finally{q('Photo').disabled=false}
  }
  field.onchange=()=>read(field.files[0])
  async function read(file,shelfSize){
    field.value=''
    if(!file||!canDiscard())return
    clean()
    const id=stamp
    try{
      if(/\.(zip|csv|json)$/i.test(file.name)){
        q('Note').hidden=true
        await loadData(file,id);return
      }
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>36*1024*1024)throw Error('请选择 36 MiB 以内的 PNG、JPG 或 WebP')
      status.textContent='正在本机打开图片…'
      const original=await createImageBitmap(file)
      if(id!==stamp||!modal.open){original.close();return}
      if(original.width*original.height>64000000||Math.max(original.width,original.height)>12000){
        original.close();throw Error('图片过大，请裁去多余边框或使用分区图。')
      }
      const exact=await verifiedPlate(file,original,palette).catch(()=>null)
      if(id!==stamp||!modal.open){original.close();return}
      bitmap=original;sourceFile=file;q('Photo').hidden=!importPhoto||!!exact
      name=file.name.replace(/\.[^.]+$/,'').slice(0,18).replace(/[\ud800-\udbff]$/,'')||'识别草稿'
      const ratio=Math.min(1,1400/Math.max(original.width,original.height))
      map.width=Math.max(1,Math.round(original.width*ratio));map.height=Math.max(1,Math.round(original.height*ratio))
      map.hidden=false;q('Empty').hidden=true;redraw()
      if(exact){
        const key=await reviewKey(file,exact.region,palette).catch(()=>'')
        if(id!==stamp||!modal.open)return
        name=exact.name;region=exact.region;cells=exact.rows.flat().map(code=>({code,matched:true}))
        journal=corrections(key,cells,valid)
        controls(false);q('Cols').value=region.cols;q('Rows').value=region.rows
        q('Dims').hidden=q('Review').hidden=false;ready=true;startReview()
        q('Count').textContent=exact.name+(exact.reconstructed?' · 分区已核对':' · 原图已匹配')
        q('Note').textContent=exact.reconstructed?'按总图、分区和用量清单还原。点图可检查任一格。':'这张总图与已逐格核对的版本一致。点图可检查任一格。'
        if(exact.legacy?.length){
          q('Check').parentElement.lastChild.textContent=' 保留旧图原编号，确认按本室 313 色表显示'
          q('Note').textContent=(exact.reconstructed?'按总图、分区和用量清单还原。':'原码已逐格匹配。')+exact.legacy.length+' 个色样与本室不同（'+exact.legacy.slice(0,6).join('、')+(exact.legacy.length>6?' 等':'')+'），配豆请以原图为准。'
        }
        return
      }
      recognize(null,shelfSize)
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
    if(canEdit()&&i>=0&&i<cols&&j>=0&&j<rows)show(j*cols+i,true)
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
    const active=canEdit()&&q('Sheet').hidden
    accept.disabled=!active||!q('Check').checked||!applied()
    q('Check').disabled=!active
    q('Blanks').hidden=!q('Sheet').hidden||groups.filter(g=>g.blank).length<2
    if(cells)for(const id of ['All','Box','Rows','Cols','Run'])q(id).disabled=!q('Sheet').hidden
    for(const id of ['Set','Void','Code','Group','Batch','Blanks'])q(id).disabled=!active
    q('Set').disabled=!active||!q('Code').value.trim()
    q('Next').disabled=!active||!groups.length
    q('Undo').disabled=!active||!past.length;q('Redo').disabled=!active||!next.length
    if(!sized()&&cells)status.textContent='尺寸变化后请重新识别。'
  }
  q('Cols').oninput=q('Rows').oninput=()=>{
    q('Check').checked=false;sheet.close()
    if(cells&&sized())show(index);else sync()
  }
  q('Check').onchange=sync
  q('Group').onchange=()=>{manualOnly=!q('Group').checked;buttons();redraw()}
  q('Next').onclick=advance
  q('Code').oninput=sync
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
        if(!assembly)journal?.save(true)
        bitmap=null;modal.close();afterImport()
      }
    }catch(e){status.textContent=e.message}
  }
  q('Close').onclick=()=>{if(canDiscard())modal.close()}
  modal.oncancel=e=>{if(!canDiscard())e.preventDefault()}
  modal.onclose=()=>{if(!modal.open)clean()}
  accept.textContent='载入'+destination
  return (file,shelfSize)=>{
    const mounted=document.getElementById('chartReader')
    if(mounted?.open)return
    if(mounted!==modal){mounted?.remove();desk.append(modal)}
    clean();status.textContent='色号图支持平直的 PNG、JPG、WebP，每边最多 208 格。ZIP、CSV 和制图草稿可直接读到 1040 格。'
    modal.showModal()
    if(file instanceof File)read(file,shelfSize)
  }
}
