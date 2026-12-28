// Corrections are sparse positions. They are always replayed on freshly decoded
// pixels, never treated as a trusted matrix or a previous final confirmation.
export async function reviewKey(file,region,palette){
  if(!crypto.subtle)return ''
  const hex=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('')
  const {x,y,width,height,cols,rows}=region
  const input=[await hex(await file.arrayBuffer()),x,y,width,height,cols,rows,palette.map(c=>[c.paletteId,c.version,c.code,c.previewHEX])]
  return 'pds-review-1:'+await hex(new TextEncoder().encode(JSON.stringify(input)))
}

export function corrections(key,cells,valid){
  let version
  try{version=key&&localStorage.getItem(key)}catch{}
  const read=()=>{
    if(!version)return []
    const data=JSON.parse(version)
    if(!Array.isArray(data)||data.length>cells.length)throw Error()
    const used=new Set()
    return data.map(pair=>{
      const [i,code]=pair
      if(!Number.isInteger(i)||!cells[i]||used.has(i)||!(code===null||valid.has(code)))throw Error()
      used.add(i)
      return [i,cells[i],{manual:true,code}]
    })
  }
  function save(remove=false){
    try{
      if(!key||version===undefined)return '仅本次有效，请勿关闭页面'
      if(localStorage.getItem(key)!==version)return '另一窗口改过核对记录，本次未覆盖。请保留窗口。'
      const edits=[]
      if(!remove)cells.forEach((c,i)=>{if(c.manual)edits.push([i,c.code])})
      if(edits.length){
        const next=JSON.stringify(edits)
        localStorage.setItem(key,next);version=next
        return '核对已暂存本机，重选原图可续上'
      }
      localStorage.removeItem(key);version=null
      return ''
    }catch{return '本机空间不足或不允许保存，请保持当前页面打开'}
  }
  try{return {saved:read(),save}}catch{return {saved:[],save:()=> '旧核对记录无法读取，已保留原件'}}
}

// An identical printed cell can be decided once. Never merge by a shared
// guess, the same reason for rejection, or one background colour.
export function pendingGroups(cells){
  const map=new Map()
  for(let i=0;i<cells.length;i++){
    const c=cells[i]
    if(c.code!==undefined)continue
    const k=c.group??-i-1
    if(!map.has(k))map.set(k,{members:[],suggestion:c.suggestion,blank:!!c.blank})
    const g=map.get(k)
    g.members.push(i)
    if(g.suggestion!==c.suggestion)g.suggestion=undefined
    if(!c.blank)g.blank=false
  }
  return Array.from(map.values()).sort((a,b)=>b.members.length-a.members.length)
}

// Each tile is a crop from the source, not a re-rendering of the suggestion.
// Only explicitly selected tiles can be accepted. Unique JPEG samples each get a tile.
export function reviewSheet(q,pick,commit,highlight){
  const list=q('Tiles'),sheet=q('Sheet')
  const size=24
  let page=0,groups=[],crop,blank=false
  const selected=new Set()
  function close(){
    selected.clear()
    sheet.hidden=true;list.replaceChildren();groups=[]
    q('Single').hidden=false;q('Batch').hidden=!q('Batch').dataset.count
  }
  function draw(){
    list.replaceChildren();list.scrollTop=0
    const shown=groups.slice(page*size,(page+1)*size)
    const allShown=()=>shown.every(g=>selected.has(g))
    const update=()=>{
      const indices=Array.from(selected).flatMap(g=>g.members)
      const n=indices.length
      q('Commit').disabled=!n
      q('Commit').textContent=n?(blank?'选中 '+n+' 格留空':'确认所选 '+n+' 格'):'请勾选看清的组'
      q('SelectPage').textContent=allShown()?'取消本页':'选中本页'
      highlight(indices)
    }
    q('Page').textContent=(page+1)+' / '+Math.ceil(groups.length/size)
    q('PrevPage').disabled=page===0
    q('NextPage').disabled=(page+1)*size>=groups.length
    for(const group of shown){
      const i=group.members[0]
      const tile=document.createElement('button')
      tile.type='button'
      tile.append(crop(i,74),document.createTextNode((blank?'无字':group.suggestion)+' ×'+group.members.length))
      tile.setAttribute('aria-pressed',String(selected.has(group)))
      tile.onclick=()=>{
        if(!selected.delete(group))selected.add(group)
        tile.setAttribute('aria-pressed',String(selected.has(group)))
        update()
      }
      list.append(tile)
    }
    q('SelectPage').onclick=()=>{
      const all=allShown()
      for(const [i,tile] of Array.from(list.children).entries()){
        if(all)selected.delete(shown[i]);else selected.add(shown[i])
        tile.setAttribute('aria-pressed',String(!all))
      }
      update()
    }
    q('Commit').onclick=()=>{
      if(sheet.hidden||!selected.size)return
      const edits=Array.from(selected).flatMap(g=>g.members.map(i=>[i,blank?null:g.suggestion]))
      close();commit(edits)
    }
    update()
  }
  q('PrevPage').onclick=()=>{page--;draw()}
  q('NextPage').onclick=()=>{page++;draw()}
  q('CancelBatch').onclick=()=>{close();pick()}
  return {close,open(all,drawCrop,empty=false){
    blank=empty
    groups=all.filter(g=>empty?g.blank:g.suggestion)
    if(!groups.length)return
    q('SheetNote').textContent=blank?'这些原格没有清晰文字。白色也可能是豆子，只选择确定留空的格子。':'小图来自原图，数字是格数。仅列出字样和底色一致的基础色建议。点选看清的组，翻页保留选择。'
    crop=drawCrop;page=0
    q('Single').hidden=q('Batch').hidden=true;sheet.hidden=false
    draw()
  }}
}
