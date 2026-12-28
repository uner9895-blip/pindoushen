import {selectZipFiles,unpack,decodeCSV} from './package-import.js'
import {cellsFromCSV} from './production.js'

const MiB=1024**2
export function validateGrid(grid,table){
  const {rows,reference,name}=grid||{}
  if(reference!==table.fingerprint)throw Error('色板版本不一致，请保留原件并核对用色。')
  const known=new Set(table.colors.map(c=>c.code))
  const w=rows?.[0]?.length
  if(!Array.isArray(rows)||!rows.length||rows.length>1040||!w||w>1040)throw Error('矩阵尺寸须在 1 到 1040 格之间')
  let count=0
  for(let y=0;y<rows.length;y++){
    const row=rows[y]
    if(!Array.isArray(row)||row.length!==w)throw Error('第 '+(y+1)+' 行缺列，未写入作品')
    for(let x=0;x<w;x++){
      if(row[x]===null)continue
      if(!known.has(row[x]))throw Error('第 '+(y+1)+' 行 '+(x+1)+' 列色号待核。请检查色板，未自动换色。')
      count++
    }
  }
  if(!count)throw Error('图纸全为空位。请换一张含色号的图纸。')
  if(typeof name!=='string'||!name.trim()||name.length>80)throw Error('图纸名称不完整')
  return {grid:{name,rows,reference},count}
}
function csvGrid(text,name,table){
  const rows=cellsFromCSV(text).map(r=>r.map(c=>['','空位','空','-'].includes(c)?null:c))
  return validateGrid({name,rows,reference:table.fingerprint},table)
}
function jsonGrid(text,table){
  let data
  try{data=JSON.parse(text)}catch{throw Error('JSON 缺少内容或已损坏')}
  if(data?.format!=='pds-curator/1')throw Error('请使用制图室下载的 JSON 草稿或逐格 CSV')
  const parsed=validateGrid(data,table)
  if(data.direction==='mirror'&&!parsed.grid.name.endsWith(' · 镜像'))parsed.grid.name=parsed.grid.name.slice(0,74)+' · 镜像'
  return {...parsed,direction:data.direction}
}
// Earlier distribution packs contain a CSV and a sheet description, not
// a second editable draft. Accept only a complete, consistent PDS pair.
async function plateData(entries,table){
  const info=entries.filter(f=>/工程(?:信息|版本)\.json$/i.test(f.name))
  if(!info.length)return
  if(info.length>2||entries.length!==info.length*2)throw Error('制作包包含其他数据，请选择一份逐格 CSV。')
  const plates=[]
  for(const entry of info){
    const stem=entry.name.replace(/工程(?:信息|版本)\.json$/i,'')
    const matches=entries.filter(f=>f.name===stem+'逐格矩阵.csv')
    if(matches.length!==1)throw Error('找不到与工程信息对应的逐格矩阵。')
    const m=JSON.parse(decodeCSV(await unpack(entry)))
    const direction=m.direction||m.orientation
    if(m.format||m.rows||!['normal','mirror','mirror_horizontal'].includes(direction)||
      m.palette_id!=='PDS'||m.palette_version!=='1.0'||!m.colors)throw Error('原工程色板或方向无法核实，请保留原件。')
    const mirror=direction!=='normal'
    if(mirror!==stem.includes('镜像'))throw Error('文件名与工程方向不一致。')
    const title=m.title||m.name
    if(typeof title!=='string'||!title.trim())throw Error('工程缺少作品名。')
    const csv=await unpack(matches[0]),text=decodeCSV(csv)
    const expected=m.current_matrix_sha256||m.matrix_sha256
    // Older writers hashed the CSV bytes, UTF-8 without BOM, or LF text.
    const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
    if(!expected||!(await sha(csv)===expected||await sha(new TextEncoder().encode(text))===expected||
      await sha(new TextEncoder().encode(text.replace(/\r\n/g,'\n').replace(/\n$/,'')))===expected))throw Error('矩阵校验不符，请核对制作包。')
    const parsed=csvGrid(text,title+(mirror?' · 镜像':''),table)
    const {grid:{rows},count}=parsed
    if(rows.length!==m.height||rows[0].length!==m.width||
       (m.blanks??m.empty_count)!==m.width*m.height-count||
       (m.total_beads??m.bead_count??count)!==count)throw Error('尺寸、空位或颗数和原始工程不同。')
    const usage=new Map()
    for(const row of rows)for(const code of row)if(code)usage.set(code,(usage.get(code)||0)+1)
    if(usage.size!==Object.keys(m.colors).length||(m.color_count??usage.size)!==usage.size)throw Error('原工程和矩阵的用色数不同。')
    for(const [code,n] of usage){
      const label=m.colors[code],sample=table.colors.find(c=>c.code===code)
      if(!sample||sample.paletteId!==m.palette_id||sample.version!==m.palette_version||
        String(label?.hex||label).toUpperCase()!==sample.previewHEX.toUpperCase()||
        (label?.count??m.beads?.[code]??n)!==n)throw Error('色号 '+code+' 与工程色样或用量冲突。')
    }
    plates.push({...parsed,title,direction:mirror?'mirror':'normal'})
  }
  if(plates.length===1)return plates[0]
  const a=plates.find(p=>p.direction==='normal'),b=plates.find(p=>p.direction==='mirror')
  if(!a||!b||a.title!==b.title||a.grid.rows.length!==b.grid.rows.length||
    a.grid.rows.some((row,i)=>row.length!==b.grid.rows[i].length||row.some((v,j)=>v!==b.grid.rows[i][row.length-j-1])))
    throw Error('两张矩阵不是同一作品的正向与镜像，请单独核对原件。')
  return {...a,alternate:b}
}
export async function parsePattern(file,table){
  const name=file.name.replace(/\.[^.]+$/,'').slice(0,60)||'外部图纸'
  if(!file.size||file.size>96*MiB)throw Error('请选择有效图纸，制作包最多 96 MiB')
  const ext=file.name.toLowerCase().split('.').at(-1)
  if(ext!=='zip'&&file.size>12*MiB)throw Error('逐格数据文件最大 12 MiB')
  if(ext==='json')return jsonGrid(await file.text(),table)
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(ext==='csv')return {...csvGrid(decodeCSV(bytes),name,table),unbound:true}
  if(ext!=='zip')throw Error('请选择 ZIP、JSON、CSV 或图片')
  const entries=selectZipFiles(bytes,path=>/\.(json|csv)$/i.test(path)&&!/(?:统计|色卡|清单|用量|[\\/]分区|分区图|usage|legend|palette|manifest)/i.test(path))
  const plate=await plateData(entries,table)
  if(plate)return plate
  function one(pattern,label){
    const files=entries.filter(e=>pattern.test(e.name))
    if(files.length>1)throw Error('包内有多份'+label+'，请按方向拆开或选择其中的逐格数据。')
    return files[0]
  }
  const json=one(/\.json$/i,'草稿'),csv=one(/\.csv$/i,'矩阵')
  if(!json&&!csv)throw Error('包里没有逐格矩阵。只有图片时，解压后选择色号总图。')
  const a=json&&jsonGrid(new TextDecoder().decode(await unpack(json)),table)
  const b=csv&&csvGrid(decodeCSV(await unpack(csv)),name,table)
  if(a&&b&&a.grid.rows.some((r,i)=>r.length!==b.grid.rows[i]?.length||r.some((c,j)=>c!==b.grid.rows[i][j]))||a&&b&&a.grid.rows.length!==b.grid.rows.length)
    throw Error('包内 CSV 与 JSON 的方向、尺寸或原码不一致，请核对原件')
  return a||{...b,unbound:true}
}

export function extractLink(message){
  const link=message.match(/https?:\/\/[^\s"'<>【】《》“”‘’，。；！？、（）]+/i)?.[0]?.replace(/[.,;!)\]}]+$/,'')
  if(!link)throw Error('没有找到网址，粘贴完整的分享文字也可以。')
  let url
  try{url=new URL(link)}catch{throw Error('链接格式不完整')}
  const host=url.hostname
  if(url.username||url.password)throw Error('不接受带账号或密码的网址')
  const local=url.origin===location.origin&&url.pathname.startsWith(new URL('.',location.href).pathname)
  if(!local&&(url.protocol!=='https:'||url.port||!host.includes('.')||/(^|\.)localhost$|\.local$|\.internal$|\.\d+$/.test(host)))
    throw Error('请使用公开 HTTPS 地址，不接受本机或局域网地址。')
  if(local&&!/^books\/\d{3}-(?:normal|mirror)\.png$/i.test(url.pathname.slice(new URL('.',location.href).pathname.length)))
    throw Error('站内请复制正向或镜像总图的链接。')
  const platform=/(^|\.)(xiaohongshu\.com|xhslink\.com)$/.test(host)?'小红书':
    /(^|\.)(douyin\.com|iesdouyin\.com)$/.test(host)?'抖音':''
  return {url:url.href,platform,host}
}
export function requestFile(url,signal){
  const worker=new Worker(new URL('./link-fetch.js',import.meta.url),{type:'module'})
  return new Promise((resolve,reject)=>{
    const end=(reason,file)=>{
      worker.terminate();clearTimeout(timer);signal.removeEventListener('abort',cancel)
      if(reason)reject(Error(reason));else resolve(file)
    }
    const cancel=()=>end('已取消链接读取')
    const timer=setTimeout(()=>end('来源响应较慢，请保存原图后导入。'),18000)
    worker.onerror=e=>{e.preventDefault();end('读取失败，请直接选择文件')}
    worker.onmessage=e=>end(e.data.error,e.data.file)
    if(signal.aborted)return cancel()
    signal.addEventListener('abort',cancel,{once:true})
    worker.postMessage(url)
  })
}
