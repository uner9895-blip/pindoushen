import {packPanel} from './printing.js?g6'
import {wallPanel} from './wall.js?g6'
import {cropping} from './crop.js?g6'
import {chartReader} from './reader.js?g6'
import {projects} from './projects.js?g6'
import {relief} from './relief.js?g6'
import {cutout} from './cutout.js?g6'
import {tools} from './valley.js?g4'

export function ribbon(studio,leave){
  const {desk,panel,inform}=studio
  const $=id=>desk.querySelector('#mk-'+id)
  const bar=desk.querySelector('.mk-tools'),top=desk.querySelector('.mk-head')
  const crop=cropping(studio)
  tools()
  packPanel(studio)
  wallPanel(studio)
  desk.querySelector('#mk-parameters')?.setAttribute('aria-label','图片参数')
  desk.querySelector('.deskTips:last-child p').textContent='选照片后自动配色，放大后可拖动小图。要原样保留色号，点裁剪。调格数会重新取样，可以撤销。'
  const host=document.createElement('div')
  host.className='commandBand'
  host.innerHTML=`<div class="commandLine"><button id="studioBack" type="button" title="返回上一页，在本页保留画稿"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg>返回</button><div class="tabs" role="tablist" aria-label="功能分类"></div>
  <button id="searchAction" title="搜索功能（Alt + Q）" aria-label="搜索功能"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m16 16 5 5"/></svg><span>搜索功能</span><kbd>Alt Q</kbd></button></div>
  <div class="commandPanels"></div>`
  top.after(host)
  const tabs=host.querySelector('.tabs'),panels=host.querySelector('.commandPanels')
  const button=(label,cb,where)=>{
    const b=document.createElement('button')
    b.type='button';b.textContent=label;b.onclick=cb;where.append(b);return b
  }
  const question=document.createElement('dialog')
  question.id='findAction';question.setAttribute('aria-label','搜索功能')
  question.innerHTML=`<div class="mk-caption"><h2>搜索功能</h2><button>关闭 ×</button></div>
  <input id="actionQuery" autocomplete="off" type="search" placeholder="试试 裁剪、比例、吸管、PDF 或 A1" aria-label="输入功能名或色号">
  <div class="actionResults"></div>`
  desk.append(question)
  const query=question.querySelector('input'),results=question.querySelector('.actionResults')
  question.querySelector('button').onclick=()=>question.close()
  const paint=()=>panel('paint')
  const click=id=>()=>{
    const b=$(id)
    if((b.hidden&&!['new','open','help','theme'].includes(id))||b.disabled)return inform(id==='proof'?'先画几颗豆，再生成图纸。':'当前画布暂时用不到这项工具。')
    b.click()
  }
  const focus=id=>()=>{
    if($('parameters').hidden&&id!=='name'&&id!=='speed')return inform('这是手绘画布。可以直接裁剪，或用照片转图配色。')
    panel('photo')
    const input=$(id)
    input.closest('details')?.setAttribute('open','')
    if(input.disabled)$(id==='clean'?'use-clean':'use-limit').click()
    input.focus();input.scrollIntoView({block:'nearest'})
  }
  const colors=(id,code)=>()=>{
    $('ink').click()
    $(id).click();$('find').value=code||''
    $('find').dispatchEvent(new Event('input'))
  }
  const view=id=>()=>{
    if($('views').hidden)return inform('当前没有原图，请先点「加底图」。')
    paint();$(id).click()
  }
  const manual=()=>{$('manual').click()}
  const exportKind=kind=>()=>{
    if($('proof').disabled)return inform('请先画几颗豆，再导出图纸。')
    desk.dataset.exportIntent=kind
    $('proof').click()
  }
  const scan=chartReader(studio,()=>activate('绘制'))
  const mask=cutout(studio),showRelief=relief(studio)
  const book=projects(studio,()=>activate('绘制'))
  const actions={
    '文件':[['新建画布','空白 新图','new'],['识别色号图','导入 图纸识别 OCR 格子 识图',scan],['照片转图','导入图片 上传 自动生成','import'],['打开草稿','导入 JSON','open'],['作品集','本机 保存 分类',book.shelf],['存入作品集','版本 保存到本机',book.keep],['保存草稿','另存为 工程','save'],['作品改名','标题',focus('name')],['双鲤示例','练习 鲤鱼','demo'],['图纸馆','浏览 下载','back']],
    '绘制':[],
    '图片':[['抠图','去背景 透明 擦除 补回',mask],['识别色号图','导入 已有 编号图纸 OCR',scan],['裁剪','剪裁 截图 取景 去掉 切图 剪切 比例',crop],['照片转图','自动配色','import'],['尺寸与比例','宽高 格数 分辨率 行列 大小',focus('w')],['取景放大','缩放',focus('scale')],['限制用色','配色 数量',focus('limit')],['去杂色','降噪',focus('clean')],['看原图','底图',view('original')],['叠着改','浓度 透明度',view('mix')],['加底图','手绘 参考','trace'],['移除底图','照片','detach']],
    '颜色':[['本图用色','当前 统计',colors('used')],['基础 221','常用颜色',colors('base')],['特殊 92','珠光 材质 夜光',colors('special')],['全部 313','查色 色盘',colors('all')],['整色替换','换色 批量','batch'],['一键删色','去色','remove']],
    '视图':[['立体预览','3D 立体 拼豆 成品 旋转 孔洞',showRelief],['看原图','照片',view('original')],['叠着改','底图',view('mix')],['看图纸','矩阵','chart'],['显示色号','编号','labels'],['显示坐标','标尺','axis'],['放大','缩放','in'],['缩小','缩放','out'],['全图','居中 复位','fit'],['切换明暗','日间 夜间','theme']],
    '拼豆':[['辅助拼豆','按色 按区 按行 制作 进度',book.guide],['我的豆仓','补豆 库存 备料 缺色 清单',book.stock],['作品集','继续拼 本机',book.shelf],['存入作品集','另存 版本',book.keep]],
    '导出':[['总图与镜像','正向 反向 打印',exportKind('total')],['无编号预览','效果图',exportKind('preview')],['色号清单','用量 颗数',exportKind('list')],['分区图','切分 小板 导航 缩略图',exportKind('tile')],['打印 PDF','文件',exportKind('pdf')],['完整制作包','ZIP 打包',exportKind('zip')]],
    '帮助':[['动手演示','教学 如何做图 新手','help'],['工具说明','用法 查找',manual],['估算工时','每小时 速度',focus('speed')],['快捷键','键盘 操作',()=>{manual();$('topic').value='24';$('topic').dispatchEvent(new Event('change'));$('definition').textContent='Ctrl + Z 撤销，Ctrl + Y 重做。Alt + Q 搜索命令。按住 Alt 点击取色，空格加左键填充，右键擦除，中键平移，滚轮缩放。'}]]
  }
  const toolEntries=[],switches=new Map(),groups=new Map()
  function activate(key){
    paint()
    for(const [name,b] of switches){
      const on=name===key
      b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1
      groups.get(name).hidden=!on
    }
    const current=switches.get(key)
    if(current.offsetLeft+current.offsetWidth>tabs.clientWidth+tabs.scrollLeft||current.offsetLeft<tabs.scrollLeft)tabs.scrollLeft=current.offsetLeft-10
  }
  for(const [key,items] of Object.entries(actions)){
    const tab=button(key,()=>activate(key),tabs)
    switches.set(key,tab)
    const group=key==='绘制'?bar:document.createElement('div')
    group.classList.add('bandTools')
    group.setAttribute('role','tabpanel')
    group.id='band-'+switches.size;tab.id='cmd-'+switches.size
    tab.setAttribute('role','tab');tab.setAttribute('aria-controls',group.id)
    group.setAttribute('aria-labelledby',tab.id)
    panels.append(group);groups.set(key,group)
    for(const [title,tags,cmd] of items){
      const run=typeof cmd==='function'?cmd:click(cmd)
      const b=button(title,run,group)
      if(title==='裁剪')b.id='mk-crop'
      toolEntries.push({title,tags,key,run})
    }
  }
  const shortcut=button('裁剪',crop,bar);shortcut.id='mk-trim'
  shortcut.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2v16h16M2 6h16v16"/></svg>裁剪'
  bar.insertBefore(shortcut,$('width').closest('label'))
  const three=button('立体预览',showRelief,bar);three.id='mk-relief'
  const history=document.createElement('div')
  history.className='historyKeys'
  history.append($('undo'),$('redo'))
  host.append(history)
  const quick=document.createElement('div')
  quick.className='quick';quick.append($('import'))
  button('识别色号图',scan,quick).id='quickChart'
  quick.append($('save'),$('proof'))
  host.querySelector('.commandLine').append(quick)
  // No masthead in the working area. Home and gallery remain under File.
  const parent=groups.get('文件')
  parent.lastElementChild.replaceWith($('back'))
  const back=()=>{paint();leave()}
  host.querySelector('#studioBack').onclick=back
  toolEntries.push({title:'返回',tags:'离开 退出 上一页',key:'文件',run:back})
  const home=()=>leave('home')
  button('回首页',home,parent)
  toolEntries.push({title:'回首页',tags:'主页',key:'文件',run:home})
  for(const id of ['file','draft','open','new','theme','help'])desk.append($(id))
  for(const id of ['open','new','theme','help'])$(id).hidden=true
  top.remove();desk.removeAttribute('aria-labelledby');desk.setAttribute('aria-label','拼豆神制图室')
  switches.get('绘制').setAttribute('autofocus','')
  $('file').addEventListener('change',()=>activate('绘制'))
  $('start').addEventListener('close',()=>activate('绘制'))
  for(const b of bar.querySelectorAll('[data-tool]')){
    toolEntries.push({title:b.textContent.trim(),tags:({pick:'吸管 采色',pen:'铅笔 画画',eraser:'橡皮 橡皮擦 清除',fill:'油漆桶',move:'拖动 抓手',rect:'方形',ellipse:'圆形'})[b.dataset.tool]||'',key:'绘制',run:()=>b.click()})
  }
  for(const [id,title] of [['undo','撤销'],['redo','重做'],['ink','当前画笔']])toolEntries.push({title,tags:'',key:'绘制',run:click(id)})
  toolEntries.push({title:'笔宽',tags:'粗细 画笔大小',key:'绘制',run:()=>$('width').focus()})
  tabs.onkeydown=e=>{
    const items=[...switches.keys()]
    if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return
    e.preventDefault()
    const now=items.indexOf(e.target.textContent)
    const next=items[e.key==='Home'?0:e.key==='End'?items.length-1:(now+(e.key==='ArrowRight'?1:-1)+items.length)%items.length]
    activate(next);switches.get(next).focus()
  }
  activate('绘制')
  function search(){
    const key=query.value.toLowerCase().trim()
    const found=key?toolEntries.filter(t=>(t.title+' '+t.tags+' '+t.key).toLowerCase().includes(key)):
      toolEntries.filter(t=>['裁剪','照片转图','尺寸与比例','基础 221','取色','分区图','打印 PDF','工具说明'].includes(t.title))
    results.replaceChildren()
    const seen=new Set()
    for(const item of found){
      const {title,key,run}=item
      if(seen.has(title))continue
      seen.add(title)
      const b=button(title,()=>{question.close();activate(key);run()},results)
      const path=document.createElement('small');path.textContent=key+'　↗';b.append(path)
    }
    if(/^[a-z]{1,2}\d{1,3}$/.test(key)){
      button('到色盘查找 '+key.toUpperCase(),()=>{question.close();activate('颜色');colors('all',key)()},results)
    }
    if(!results.childElementCount)results.textContent='没有匹配的功能。试试「图片」「颜色」或「导出」。'
  }
  const open=()=>{query.value='';search();question.showModal();query.focus()}
  host.querySelector('#searchAction').onclick=open
  query.oninput=search
  query.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();results.querySelector('button')?.click()}}
  desk.addEventListener('keydown',e=>{
    if(e.altKey&&e.code==='KeyQ'&&!desk.querySelector('dialog[open]')){e.preventDefault();open()}
  })
  return {activate}
}
