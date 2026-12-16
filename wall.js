import {edition,coordinateCSV,divide,pagesFor,picture} from './printing.js?g6'
import {archiveFiles,pdfBuilder,withPhotoDate} from './print-file.js?g6'
import {labelInk} from './model.js?g6'

const nextFrame=()=>new Promise(r=>setTimeout(r,0))
const face=d=>d.direction==='normal'?'正向':'镜像'
const format=n=>n.toLocaleString('zh-CN')
const W=1190,H=1684
// Draw reusable artwork once. The grid stays as searchable vector text even on a 400-board job.
async function sheet(d,locate){
  const mark=new Image()
  mark.src=d.watermark;await mark.decode()
  const c=document.createElement('canvas')
  c.width=W;c.height=H
  const g=c.getContext('2d',{alpha:false})
  g.fillStyle='#fff';g.fillRect(0,0,W,H)
  g.fillStyle='#f3f2e9';g.fillRect(0,0,W,114)
  g.fillStyle='#18433e';g.font='bold 48px "Microsoft YaHei",serif'
  g.fillText(d.meta.name,28,76,690)
  g.font='bold 29px "Microsoft YaHei",sans-serif'
  g.fillText(face(d)+'  /  拼豆墙',744,70)
  g.drawImage(mark,954,9,211,94)
  g.font='26px "Microsoft YaHei",sans-serif'
  g.fillText('底板                       序号',29,186)
  g.fillText('行                         列',29,252)
  g.font='21px "Microsoft YaHei",sans-serif'
  g.fillText('右上红框标出本区位置。点页眉回到导航。',29,311)
  g.fillText('每格一颗，空格不摆豆。四边使用全墙坐标。',29,363)
  g.fillText('拼豆神    /    '+d.meta.w+' × '+d.meta.h+' 格     ·     '+face(d)+'     ·     '+format(d.meta.beads)+' 颗',32,1654)
  g.fillText('请按色号取豆，实物颜色以手中色卡为准。',738,1654,426)
  locate(g,820,130,320,255)
  const blob=await new Promise(r=>c.toBlob(r))
  if(!blob)throw Error('打印底图生成失败')
  return blob
}

function vectors(d){
  const {w,h}=d.meta
  const colors=new Map(d.legend.map(c=>{
    // The only text interpolated into PDF commands comes from the checked-in code table.
    if(!/^[a-zA-Z0-9-]{1,8}$/.test(c.code)||!/^#[a-fA-F0-9]{6}$/.test(c.hex))throw Error('请检查色板编号')
    const rgb=c.hex.slice(1).match(/../g).map(v=>(parseInt(v,16)/255).toFixed(4)).join(' ')
    return [c.code,{rgb,ink:labelInk(c.hex)==='#fff'?1:0}]
  }))
  const z=Math.min(320/w,255/h),ax=820+(320-z*w)/2,ay=130+(255-z*h)/2
  return tile=>{
    const rows=d.rows.slice(tile.y,tile.y+tile.h).map(r=>r.slice(tile.x,tile.x+tile.w))
    const out=[],s=20,l=(W-s*tile.w)/2,t=999-s*tile.h/2
    const write=(x,y,str,size=12,ink=0)=>{
      const k=String(str).length*size*.3
      out.push(ink+' g BT /F1 '+size+' Tf '+(x-k).toFixed(2)+' '+(H-y-size*.31).toFixed(2)+' Td ('+str+') Tj ET')
    }
    write(154,177,tile.id,46)
    write(464,177,(tile.index+1)+' / '+tile.all,34)
    write(155,244,(tile.y+1)+'-'+(tile.y+tile.h),26)
    write(464,244,(tile.x+1)+'-'+(tile.x+tile.w),26)
    const box=[ax+tile.x*z,H-ay-(tile.y+tile.h)*z,Math.max(1,tile.w*z),Math.max(1,tile.h*z)].map(v=>v.toFixed(2)).join(' ')
    out.push('1 G 9 w '+box+' re S 0.84 0.16 0.07 RG 5 w '+box+' re S')
    for(let j=0;j<tile.h;j++){
      const row=rows[j]
      for(let i=0;i<row.length;){
        const id=row[i],from=i++
        while(i<row.length&&row[i]===id)i++
        if(id!==null)out.push(colors.get(id).rgb+' rg '+(l+s*from)+' '+(H-t-s*(j+1))+' '+s*(i-from)+' '+s+' re f')
      }
    }
    out.push('0.53 G')
    for(let j=0;j<=tile.h;j++){
      const y=H-t-j*s
      out.push((j%26?'0.42':'1.6')+' w '+l+' '+y+' m '+(l+tile.w*s)+' '+y+' l S')
      if(j===tile.h)continue
      for(const x of [l-29,l+tile.w*s+29])write(x,t+(j+.5)*s,tile.y+j+1,14)
      rows[j].forEach((id,i)=>{
        if(id!==null)write(l+(i+.5)*s,t+(j+.5)*s,id,Math.min(14,Math.floor(31/id.length)),colors.get(id).ink)
      })
    }
    for(let i=0;i<=tile.w;i++){
      const x=l+s*i
      out.push((i%26?'0.42':'1.6')+' w '+x+' '+(H-t)+' m '+x+' '+(H-t-tile.h*s)+' l S')
      if(i<tile.w)for(const y of [t-26,t+tile.h*s+26]){
        const value=tile.x+i+1
        if(value<100)write(x+s/2,y,value,13)
        else out.push('q 0 1 -1 0 '+(x+s/2)+' '+(H-y)+' cm 0 g BT /F1 14 Tf '+(-String(value).length*4.2).toFixed(2)+' -4.34 Td ('+value+') Tj ET Q')
      }
    }
    return out.join('\n')
  }
}

async function bundle(source,d,locate,plan,pages,signal,progress,zip){
  const entries=[],time=Date.now(),pdf=await pdfBuilder(plan.parts.length+3)
  const png=async(page,number)=>{
    const {blob,links}=await page.draw()
    signal.throwIfAborted()
    await pdf.add(blob,links?.length?links:[{x:0,y:0,width:1800,height:175,page:2}])
    if(zip){
      const date=new Date(time-number*3000)
      entries.push(['0'+number+'_'+page.file.slice(3),await withPhotoDate(blob,date),date])
    }
  }
  for(const [i,key] of ['cover','map','list'].entries()){
    progress('正在生成预览、导航与清单  '+(i+1)+' / 3')
    signal.throwIfAborted()
    await png(pages.find(p=>p.key===key),i+1)
  }
  const template=await sheet(d,locate),draw=vectors(d)
  for(const p of plan.parts){
    progress('正在排版底板 '+p.id+'   '+(p.index+1)+' / '+p.all)
    if(p.index%5===0)await nextFrame()
    signal.throwIfAborted()
    await pdf.add(template,[{x:0,y:0,width:W,height:355,page:2}],draw(p))
  }
  const file=pdf.finish()
  if(!zip)return file
  progress('正在核对并打包…')
  const project={name:source.name,reference:source.reference,rows:d.rows,format:'pds-curator/1',direction:d.direction}
  entries.push(['04_'+face(d)+'_全墙分页色号图.pdf',file,new Date(time)],
    ['05_逐格矩阵.csv',new Blob([coordinateCSV(d)]),new Date(time)],
    ['06_制图草稿.json',new Blob([JSON.stringify(project)]),new Date(time)])
  return archiveFiles(entries,signal)
}

export function wallPanel({desk,download,data,focus,inform}){
  const room=document.createElement('dialog')
  room.id='wallRoom';room.setAttribute('aria-label','拼豆墙导航和导出')
  room.innerHTML=`<header><strong>拼豆墙</strong><span id="wallSize"></span><button id="wallBack">返回画布</button></header>
    <div class="wallGrid"><div class="wallLeft">
      <canvas id="wallMap" aria-label="点选底板位置"></canvas>
      <div class="wallSelect"><button id="wallPrev">上一块</button><select aria-label="选择底板" id="wallTile"></select><button id="wallNext">下一块</button></div>
      <div id="wallBounds"></div>
    </div><div class="wallRight">
      <h3>底板定位</h3>
      <p>轻点全图选一块，红框标出位置。每块 52 × 52 格，边缘保留实际格数。</p>
      <div><button class="primary" id="wallEdit">去这块精修</button><button data-wall="tile">本块高清图</button></div>
      <h3>整墙图纸</h3>
      <p>色号图按底板分页。PDF 点导航区号跳转，点页眉返回。制作包另含预览、导航、用量清单、CSV 和草稿。</p>
      <div><button data-wall="cover">效果预览</button><button data-wall="map">分区导航</button><button data-wall="list">用量清单</button></div>
      <label><input type="checkbox" id="wallOK"> 已核对正向构图和用色</label>
      <label><input type="checkbox" id="wallMirror" disabled> 作品里没有文字，导出镜像版</label>
      <div><button data-wall="pdf">分页 PDF</button><button data-wall="zip" class="primary">整墙制作包</button></div>
      <output id="wallStatus" role="status"></output><button id="wallStop" hidden>取消生成</button>
    </div></div>`
  desk.append(room)
  const open=document.createElement('button')
  open.id='mk-wall';open.hidden=true;open.textContent='底板'
  open.title='点选整墙中的一块底板，放大精修'
  desk.querySelector('#mk-out').before(open)
  open.onclick=()=>desk.querySelector('#mk-proof').click()
  const q=id=>room.querySelector('#wall'+id),select=q('Tile'),canvas=q('Map'),ok=q('OK'),mirror=q('Mirror')
  let source,d,plan,pages,locate,abort
  const current=()=>plan.parts[select.selectedIndex]
  const status=s=>{q('Status').textContent=s}
  function sync(){
    const part=current(),{w,h}=d.meta
    q('Prev').disabled=!part.index;q('Next').disabled=part.index===part.all-1
    q('Edit').disabled=mirror.checked
    mirror.disabled=!ok.checked
    for(const b of room.querySelectorAll('[data-wall="pdf"],[data-wall="zip"]'))b.disabled=!ok.checked
    const g=canvas.getContext('2d')
    canvas.width=Math.max(1,Math.round(1600*w/Math.max(w,h)));canvas.height=Math.round(1600*h/Math.max(w,h))
    locate(g,0,0,canvas.width,canvas.height,plan.parts,part)
    const x=part.x+1,y=part.y+1
    q('Bounds').textContent=face(d)+' · '+part.id+'　行 '+y+'–'+(y+part.h-1)+'　列 '+x+'–'+(x+part.w-1)
    if(!d.meta.beads)return status('先选一块底板开始画。画好后可以下载。')
    status(mirror.checked?'镜像只改变导出方向。回到正向后可精修。':ok.checked?'将导出正向图纸。':'请先核对构图及色号，再下载全套。')
  }
  function refresh(){
    const blank=!source.rows.some(row=>row.some(v=>v!==null))
    d=blank?{direction:'normal',meta:{w:source.rows[0].length,h:source.rows.length,beads:0},rows:source.rows,legend:[]}:
      edition(source,mirror.checked?'mirror':'normal')
    ok.disabled=blank
    for(const b of room.querySelectorAll('[data-wall]'))b.disabled=blank
    locate=picture(d)
    pages=pagesFor(d,[plan],null,locate)
    sync()
  }
  desk.addEventListener('wall-export',()=>{
    try{
      source=data()
      const h=source.rows.length,w=source.rows[0].length
      ;[plan]=divide(w,h,'wall')
      select.replaceChildren(...plan.parts.map(p=>new Option(p.id+'   ·   '+(p.index+1)+' / '+p.all,p.id)))
      ok.checked=mirror.checked=false
      refresh()
      q('Size').textContent=w+' × '+h+' 格　'+format(d.meta.beads)+' 颗　'+plan.nx+' × '+plan.ny+' 块'
      room.showModal()
    }catch(e){inform(e.message)}
  })
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect(),{w,h}=d.meta
    const col=Math.floor((e.clientX-r.left)/r.width*w/52),row=Math.floor((e.clientY-r.top)/r.height*h/52)
    if(col>=0&&row>=0&&col<plan.nx&&row<plan.ny){select.selectedIndex=row*plan.nx+col;sync()}
  }
  q('Prev').onclick=()=>{select.selectedIndex--;sync()}
  q('Next').onclick=()=>{select.selectedIndex++;sync()}
  select.onchange=sync
  ok.onchange=()=>{if(!ok.checked&&mirror.checked){mirror.checked=false;refresh()}else sync()}
  mirror.onchange=refresh
  q('Edit').onclick=()=>{
    const {x,y,w,h}=current()
    room.close();focus(x,y,w,h)
  }
  q('Back').onclick=()=>room.close()
  q('Stop').onclick=()=>abort?.abort()
  room.oncancel=e=>{if(abort){e.preventDefault();abort.abort()}}
  room.onclose=()=>{abort?.abort();source=d=plan=pages=locate=null;canvas.width=1}
  function working(on){
    for(const el of room.querySelectorAll('header,.wallLeft,.wallRight > div,.wallRight > label'))el.inert=on
    q('Stop').hidden=!on
  }
  for(const b of room.querySelectorAll('[data-wall]'))b.onclick=async()=>{
    const kind=b.dataset.wall
    if(abort||(!ok.checked&&(mirror.checked||kind==='pdf'||kind==='zip')))return
    abort=new AbortController()
    const {signal}=abort
    working(true)
    try{
      const name=source.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')+'_'+d.meta.w+'×'+d.meta.h+'_'+face(d)+'_'
      status('正在本机生成…')
      const page=pages.find(a=>a.key===kind&&(kind!=='tile'||a.tile===current()))
      const blob=page?(await page.draw()).blob:await bundle(source,d,locate,plan,pages,signal,status,kind==='zip')
      signal.throwIfAborted()
      if(!room.open)return
      download(blob,name+(page?page.file.split('/').at(-1):kind==='zip'?'整墙制作包.zip':'分页色号图.pdf'))
      status('已请求下载，文件大小 '+(blob.size/1048576).toFixed(2)+' MiB')
    }catch(e){status(signal.aborted?'已取消，画稿未动。':e.message)}
    finally{abort=null;working(false)}
  }
}
