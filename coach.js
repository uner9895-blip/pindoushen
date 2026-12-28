import {photoCandidate} from './photo.js'

// This practice board deliberately holds neither the active canvas nor a draft reference.
export function setupCoach(colors){
  const el=id=>document.getElementById('mk-'+id)
  const desk=document.getElementById('maker'),guide=el('guide')
  const help=el('help'),base=colors.filter(c=>c.membership==='CORE221')
  help.textContent='看演示'
  const tips=[
    ['照片转图','import file demo','选照片后就会自动出初稿。先按格子取色，再从 221 个基础色里配色和去杂点。点「比较转图」试看三种拼法，再决定用哪张。手改保留，改尺寸可以撤销。底图只在本机处理。'],
    ['新建画布','new cols rows create clear','从空格开始画，不会自动配色。需要描图时，再点「加底图」。清空画布也会移除原有图案。'],
    ['加底图','trace trace-file detach','在空白画布或已打开的草稿下垫一张照片。按画布比例居中取景，不改任何色号。移除底图后已画的格子还在。'],
    ['看原图','original','只看这次取景的照片。此时拖动画面只会移动视野，不能改格子。点「叠着改」开始画。'],
    ['叠着改','mix reference under alpha over','把原图垫在图纸下。图纸浓度越低，照片越清楚。擦除一格可以露出底图，导出时这一格仍是空位。'],
    ['看图纸','chart','只看最终的拼豆颜色，选「色号」就能看到实际编号。下载的图纸始终不含底图。'],
    ['裁剪与取景','adjust origin scale trim crop','用「图片 → 裁剪」拖框，或填四边裁去几格。保留区不重新配色。调格数会重新取样，把手改格跟随位置带过去，缩小可能合并，可点撤销。'],
    ['图纸尺寸','w h lock','格数决定要摆多少颗豆。52 × 52 是 4 块 26 格小板。保持原比例时，快捷数字是最长边格数。'],
    ['最多用色','use-limit limit','例如选 16，自动配色最多用 16 种豆。颜色少更省换色，颜色多能保留更多层次。手动选色不受限制。'],
    ['去杂色','clean use-clean','尝试把孤立的小色点并入相似的邻格。太强可能吃掉眼神光或细线，调完请放大核对。'],
    ['速度与用时','speed','填入自己一小时通常能摆多少颗。预计用时按当前总颗数计算，不影响图纸。'],
    ['画笔','pen ink','点色盘选颜色，再点或拖动画布落笔。手机工具栏可左右滑动。双指一起移动或缩放。'],
    ['擦除','eraser','把碰到的格子变成空位。空位不需要放豆，和白色豆不同。电脑也可以用右键擦除。'],
    ['取色（吸管）','pick','想用图上已有的颜色？先点取色，再点那一格，画笔就换成同一个色号。电脑可按住 Alt 点格。'],
    ['填充','fill','先选新颜色，再点填充和目标格。只替换上下左右连通的同色格，遇到其他色号就停。电脑可按住空格点。'],
    ['直线','line','从起点拖到终点，松开才画好。笔宽越大，线条越粗。'],
    ['矩形','rect','按住一角拖到斜对角。勾上「实心」可以画满整个区域。'],
    ['椭圆','ellipse','按住一角向对角拖，框内会画出椭圆。横纵拖一样多就能画圆。'],
    ['笔宽与实心','width solid','笔宽按豆的格数算。勾上实心会填满刚画的矩形或椭圆。'],
    ['缩放和平移','move in out fit','手机用双指缩放和移动。电脑滚轮缩放，按住中键平移。用「全图」回到整张图。'],
    ['色盘与查色','base special used all sort find','本图只列实际已用色。基础 221 按色系找，特殊 92 按材质找。搜索框能输 A10、蓝或珠光。特殊豆请核对实物。'],
    ['整色替换','batch from to apply','把全图的一种色号换成另一种，或留空。先看预计影响多少格再确认，一次撤销整组恢复。'],
    ['一键删色','remove','开启后，点图上的一格或底部色条，就会清除全图所有同号格。删错马上点撤销。删完点「结束删色」。'],
    ['色号和坐标','labels axis','色号是买豆和摆豆用的编号。坐标从左上角第 1 行第 1 列开始。密集图可以放大查看。'],
    ['撤销与重做','undo redo','撤销刚才的一笔或整批修改，重做可以恢复。电脑用 Ctrl Z 和 Ctrl Y。裁剪、调比例也能撤销。关闭页面前请保存草稿。'],
    ['保存与打开草稿','open save draft name','保存草稿会下载一份能继续编辑的文件，保留色号和空位，不含照片。下次点打开草稿选它。想要图片请点预览与导出。'],
    ['下载图纸','proof pos usage a4','总图用来读色号，清单用来备料。核对正向后，点分区与打印，可选单区、整本 PDF 或制作包。每区右上角能看到它在全图的位置。A4 是单张 PNG。'],
    ['镜像图','pair neg direction proofread','要翻面熨烫时可以选镜像。先检查正向图，没有文字再勾选。只会左右翻转图案，编号仍可正常阅读。'],
    ['夜间模式','theme','切换工作台明暗，不会修改任何豆的颜色。'],
    ['图纸馆','back','浏览公开图纸。点开始制图可以回到当前画布。关闭或刷新网页前，记得保存草稿。'],
    ['收起色盘','collapse','收起右侧色盘，留出更多画画空间。再次点开或点当前笔色即可选颜色。'],
    ['抠图','mask-help','图片 → 抠图。先自动选边缘背景，点掉漏掉的连通部分，缩小相近色范围能减少误删。用擦除或补回笔修边，棋盘格会成为空位。去碎点只移除独立的 8 格及以下小块，注意保留题字。应用后可整步撤销。'],
    ['识别色号图','read-code','有编号的总图选这里，照片转图会重新配色。ZIP、CSV 和制图草稿直接读格。相同的原图格可成组核对，点击原图只改一格。白底可能是白豆，请先看清。'],
    ['拼豆墙','wall','每边最多 1040 格。超过 208 格点画布下方「底板」，在全图选一块，再点「去这块精修」。整墙按 52 格分页，打印 PDF 里点分区跳转。'],
    ['立体预览','relief','绘制或视图 → 立体预览。拖动旋转，滚轮缩放，点看细节查看拼豆孔。点平移后再拖动可移动作品。真实色号不变。'],
    ['作品集','local-book','拼豆 → 存入作品集，分类保存到当前浏览器。同名图纸改过色号后会存成独立版本。换设备前另存草稿。清理浏览器数据会清掉本机作品和进度。'],
    ['辅助拼豆','local-guide','拼豆 → 辅助拼豆。选底板，按色或按行逐个完成。可放大看格、标记整组和撤销。完成标记自动保存在本机，原稿、豆仓不会跟着变化。'],
    ['我的豆仓','local-stock','拼豆 → 我的豆仓。首次盘点填实际数量，没有就填 0。此后可以单独登记入库和消耗，或下载全图备料表。尚未盘点的颜色不能计算缺口。']
  ]
  const ids=new Map()
  tips.forEach(([name,keys,body],index)=>{
    for(const k of keys.split(' ')){
      ids.set(k,index)
      const node=el(k)||desk.querySelector('[data-tool="'+k+'"]')
      if(node)node.title=body
    }
  })
  for(const b of desk.querySelectorAll('.bandTools button,.quick button')){
    const caption=b.textContent.trim()
    const i=tips.findIndex(([name])=>name===caption||(caption==='存入作品集'&&name==='作品集'))
    if(i>=0){b.dataset.hint=String(i);b.title=tips[i][2]}
  }
  const chapters=[
    ['从一张照片开始','不用一个格子一个格子地填。点下面的「自动配色」，看看照片怎样变成真正的拼豆格。'],
    ['决定大小和用色','试试换成 52 格，或把颜色从 8 种加到 24 种。格数控制细节，色数决定要备几种豆。'],
    ['看清底图再动手','拖动滑块。越靠左越像照片，越靠右越像成品。在工作台点「叠着改」就能照着照片画。'],
    ['试画一笔','选个色号，再点放大后的格子。试试擦除和撤销。这里是练习区，不会改你的作品。'],
    ['看懂导出','正向总图可以照着摆，色号清单告诉你要备多少颗。镜像只翻图案，不翻色号。要下次接着改，请保存草稿。']
  ]
  guide.classList.add('tutorial')
  guide.innerHTML='<div class="mk-caption"><h2 id="mk-guide-title">跟着做一次</h2><button id="mk-got">回到画布 ×</button></div>'+
    '<div class="lessons"><button id="mk-play">动手练习</button><button id="mk-manual">工具说明</button></div>'+
    '<section id="mk-school"><h3 id="mk-chapter"></h3><div class="practice"><canvas id="mk-lesson" width="660" height="410" aria-label="双鲤练习画布"></canvas><span id="mk-counts"></span></div>'+
    '<div id="mk-try"></div><p id="mk-explain"></p><div class="mk-actions"><button id="mk-prev">上一步</button><button id="mk-next" class="primary">下一步</button></div></section>'+
    '<section id="mk-book" hidden><label>查工具<select id="mk-topic" aria-label="选择要了解的工具"></select></label><h3 id="mk-term"></h3><p id="mk-definition"></p><p>点顶栏放大镜查找功能，电脑也可按 Alt + Q。手机长按绘图工具看说明。</p><button class="primary" id="mk-practise">用示例试一次</button></section>'
  const canv=el('lesson'),ctx=canv.getContext('2d'),topic=el('topic')
  tips.forEach(([name],i)=>topic.add(new Option(name,i)))
  let step=0,n=26,budget=8,source,model,brush=5,history=[],shown=false
  const button=(caption,action,on)=>{
    const b=document.createElement('button')
    b.type='button';b.textContent=caption;b.onclick=action
    if(on!==undefined)b.setAttribute('aria-pressed',String(on))
    el('try').append(b);return b
  }
  const paint=(k=1)=>{
    const detail=step===3||step===4
    ctx.fillStyle='#173d35';ctx.fillRect(0,0,660,410)
    const r=source.width/660
    ctx.drawImage(source,0,(source.height-410*r)/2,source.width,410*r,0,0,660,410)
    let count=0
    const used=new Set()
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const id=model.matrix[y][x]
      if(id===null)continue
      count++;used.add(id)
    }
    if(detail){
      const start=Math.floor(n/4)
      for(let y=0;y<6;y++)for(let x=0;x<10;x++){
        const id=model.matrix[start+y][start+x],color=id===null?null:base[id]
        const a=x*66,b=y*(410/6)
        ctx.fillStyle=color?.previewHEX||'#f6f2e6';ctx.fillRect(a,Math.floor(b),66,69)
        ctx.strokeStyle='#13261c55';ctx.strokeRect(a,b,66,410/6)
        ctx.fillStyle=color?ink(color.previewHEX):'#6b6457'
        ctx.font='bold 23px Arial';ctx.textAlign='center';ctx.fillText(color?.code||'·',a+33,b+42)
      }
    }else if(k){
      const tiles=document.createElement('canvas');tiles.width=n;tiles.height=n
      const g=tiles.getContext('2d')
      model.matrix.forEach((row,y)=>row.forEach((id,x)=>{if(id!==null){g.fillStyle=base[id].previewHEX;g.fillRect(x,y,1,1)}}))
      ctx.imageSmoothingEnabled=false;ctx.globalAlpha=k
      ctx.drawImage(tiles,0,(n-410*n/660)/2,n,410*n/660,0,0,660,410)
      ctx.globalAlpha=1;ctx.imageSmoothingEnabled=true
    }
    el('counts').textContent=!k?'双鲤 · 原图':(detail?'局部示范':'整图 '+n+' × '+n)+'  ·  '+used.size+' 色  ·  '+count+' 颗'
  }
  function ink(code){return parseInt(code.slice(1,3),16)*.299+parseInt(code.slice(3,5),16)*.587+parseInt(code.slice(5),16)*.114>145?'#112527':'#fff'}
  function build(){
    const sample=width=>{
      const c=document.createElement('canvas')
      c.width=c.height=width
      const g=c.getContext('2d');g.imageSmoothingQuality='high'
      g.drawImage(source,0,0,width,width)
      return g.getImageData(0,0,width,width)
    }
    model=photoCandidate(sample(n),base,{budget,detailSamples:sample(n*3),speckles:.35}).project
    history=[]
  }
  function render(){
    if(!source||!model)return
    const [title,body]=chapters[step]
    el('chapter').textContent=(step+1)+' / 5　'+title
    el('explain').textContent=body
    el('prev').disabled=!step
    el('next').textContent=step<4?'下一步　›':'回到画布'
    el('try').replaceChildren()
    paint(step===0&&!shown?0:step===2?.5:1)
    canv.style.cursor=step===3?'crosshair':'default'
    if(step===0){
      button('看原图',()=>{shown=false;render()},!shown)
      button('自动配色',()=>{shown=true;render()},shown)
    }else if(step===1){
      for(const side of [26,52])button(side+' 格',()=>{n=side;build();render()},n===side)
      for(const cnt of [8,24])button(cnt+' 色',()=>{budget=cnt;build();render()},budget===cnt)
    }else if(step===2){
      const input=document.createElement('input')
      input.type='range';input.value=50;input.setAttribute('aria-label','底图和图纸对照')
      input.oninput=()=>paint(input.value/100)
      el('try').append('原图',input,'图纸')
    }else if(step===3){
      for(const id of [5,46,107,null]){
        const c=id===null?null:base[id]
        const b=button(c?.code||'擦除',()=>{brush=id;render()},brush===id)
        if(c){b.style.background=c.previewHEX;b.style.color=ink(c.previewHEX)}
      }
      button('撤销',()=>{const [r,x,v]=history.pop();model.matrix[r][x]=v;render()}).disabled=!history.length
    }else{
      const pairs=new Map()
      for(const row of model.matrix)for(const i of row)if(i!==null)pairs.set(i,1+(pairs.get(i)||0))
      for(const [i,v] of [...pairs].sort((a,b)=>b[1]-a[1]).slice(0,3)){
        const s=document.createElement('span')
        s.textContent=base[i].code+'　'+v+' 颗';s.style.borderLeft='12px solid '+base[i].previewHEX;el('try').append(s)
      }
    }
  }
  canv.onclick=e=>{
    if(step!==3||!model)return
    const r=canv.getBoundingClientRect(),start=Math.floor(n/4)
    const x=start+Math.min(9,Math.floor((e.clientX-r.left)*10/r.width))
    const y=start+Math.min(5,Math.floor((e.clientY-r.top)*6/r.height))
    if(x<start||y<start||model.matrix[y][x]===brush)return
    history.push([y,x,model.matrix[y][x]]);model.matrix[y][x]=brush;render()
  }
  function show(manual){
    el('school').hidden=manual;el('book').hidden=!manual
    el('play').setAttribute('aria-pressed',String(!manual));el('manual').setAttribute('aria-pressed',String(manual))
    if(!guide.open)guide.showModal()
    guide.scrollTop=0
  }
  function explain(i){
    show(true);topic.value=i
    el('practise').hidden=i>=31
    el('term').textContent=tips[i][0]
    el('definition').textContent=tips[i][2]
  }
  async function lesson(){
    show(false)
    if(!source){
      el('chapter').textContent='正在准备练习图…'
      try{const img=new Image();img.src='./sample.webp';await img.decode();source=img;build()}
      catch{el('chapter').textContent='练习图加载失败，请试试工具说明。';return}
    }
    render()
  }
  el('next').onclick=()=>{if(step===4){guide.close();return}step++;render()}
  el('prev').onclick=()=>{if(step>0)step--;render()}
  help.onclick=()=>{step=0;shown=false;lesson()}
  el('play').onclick=lesson
  el('manual').onclick=()=>explain(+topic.value)
  topic.onchange=()=>explain(+topic.value)
  el('practise').onclick=()=>{step=[0,1,2,3,4][topic.value<=1?0:topic.value<6?2:topic.value<=10?1:topic.value<25?3:4];lesson()}
  el('got').onclick=()=>guide.close()
  // Listen on tool controls only. Canvas gestures, sliders, system dialogs and text entry stay native.
  let hold,block
  function cancel(){if(hold)clearTimeout(hold.timer);hold=null}
  const identify=node=>{
    const b=node.closest('button,label')
    if(!b||guide.contains(b))return null
    if(b.dataset.hint!==undefined)return {i:Number(b.dataset.hint),b}
    const k=b.dataset.tool||b.id?.slice(3)||b.querySelector('input,select')?.id?.slice(3)
    const i=ids.get(k)??(b.dataset.index!==undefined||b.closest('#mk-groups')?20:b.dataset.size?7:null)
    return i==null?null:{i,b}
  }
  desk.addEventListener('pointerdown',e=>{
    cancel();block=null
    const hit=identify(e.target)
    if(!hit||e.pointerType==='mouse'||!e.isPrimary||e.target.matches('input[type=range],select,input[type=text]'))return
    hold={...hit,x:e.clientX,y:e.clientY,id:e.pointerId}
    hold.timer=setTimeout(()=>{block=hold;hold=null;explain(block.i)},530)
  },true)
  desk.addEventListener('pointermove',e=>{if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9)cancel()},true)
  for(const event of ['pointerup','pointercancel','lostpointercapture'])desk.addEventListener(event,cancel,true)
  desk.addEventListener('contextmenu',e=>{if(hold||block)e.preventDefault()},true)
  desk.addEventListener('click',e=>{
    if(block&&(e.detail||e.pointerType)){e.preventDefault();e.stopImmediatePropagation();block=null}
  },true)
  // close fires asynchronously, possibly after the next press has already started.
  // The next pointerdown arms a new gesture and clears the consumed press.
  desk.addEventListener('close',()=>{cancel();block=null;guide.close()})
}
