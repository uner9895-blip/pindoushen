// Local-only public studio data. Thumbnails are separated from the immutable grid blobs.
let opening
function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    const req=indexedDB.open('pds.public.studio.books',1)
    req.onupgradeneeded=()=>{
      for(const key of ['books','grids','tasks','stock','journal'])req.result.createObjectStore(key)
    }
    req.onsuccess=()=>{
      req.result.onversionchange=()=>{req.result.close();opening=null}
      resolve(req.result)
    }
    req.onerror=()=>reject(req.error)
  }).catch(e=>{opening=null;throw e})
  return opening
}
const result=r=>new Promise((resolve,reject)=>{
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
})
async function transact(names,fn,mode='readonly'){
  const db=await database()
  const tx=db.transaction(names,mode)
  const stores=Object.fromEntries(names.map(k=>[k,tx.objectStore(k)]))
  const done=new Promise((resolve,reject)=>{
    tx.oncomplete=resolve
    tx.onabort=()=>reject(tx.error||Error('写入未完成'))
  })
  try{
    const data=await fn(stores)
    await done
    return data
  }catch(e){
    try{tx.abort()}catch{}
    await done.catch(()=>{})
    throw e
  }
}
function check(ok,s){if(!ok)throw Error(s)}
const stale='其他窗口已修改，请关闭面板重新打开。此次修改未写入。'
export async function keyFor({rows,name,reference}){
  check(crypto.subtle,'请用安全连接打开制图室，或先下载草稿')
  const bytes=new TextEncoder().encode(JSON.stringify([reference,name,rows]))
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}
export const books=()=>transact(['books'],({books})=>result(books.getAll()))
export const saved=id=>transact(['books'],({books})=>result(books.get(id)))
export async function openSaved(id,reference){
  const data=await transact(['grids'],({grids})=>result(grids.get(id)))
  check(data&&data.reference===reference,'色板版本不一致，保留原记录')
  check(await keyFor(data)===id,'作品校验不一致，已停止读取')
  return data
}
export async function keep(grid,folder,thumb,count){
  const {rows,name,reference}=grid,id=await keyFor(grid)
  const meta={id,name,folder,thumb,w:rows[0].length,h:rows.length,count,progress:0,savedAt:Date.now()}
  return transact(['books','grids'],async({books,grids})=>{
    const prev=await result(books.get(id))
    if(prev)return prev
    books.add(meta,id);grids.add({rows,name,reference},id)
    return meta
  },'readwrite')
}
export async function fileUnder(id,folder){
  return transact(['books'],async({books})=>{
    const info=await result(books.get(id))
    check(info,'找不到本机作品')
    books.put({...info,folder},id)
  },'readwrite')
}
export async function readTask(id,grid){
  check(await keyFor(grid)===id,'图纸与进度版本不一致')
  const {rows}=grid
  const n=rows.length*rows[0].length
  return transact(['tasks','books'],async({tasks,books})=>{
    const t=await result(tasks.get(id)),meta=await result(books.get(id))
    check(meta&&meta.w*meta.h===n,'作品不存在或尺寸异常')
    if(!t){
      check(meta.progress===0,'进度记录不完整，已停止')
      return {mask:new Uint8Array(n),version:0,done:0}
    }
    check(t.mask instanceof Uint8Array&&t.mask.length===n&&t.done===meta.progress&&
      t.mask.every((v,i)=>v===0||(v===1&&rows[Math.floor(i/meta.w)][i%meta.w]!==null))&&
      t.mask.reduce((s,n)=>s+n,0)===t.done,'进度记录校验失败，保留原数据')
    return t
  })
}
export function saveTask(id,task){
  return transact(['tasks','books'],async({tasks,books})=>{
    const old=await result(tasks.get(id))
    check((old?.version??0)===task.version,stale)
    const meta=await result(books.get(id))
    check(meta&&task.done>=0&&task.done<=meta.count&&task.mask.length===meta.w*meta.h,'进度不符合图纸尺寸')
    const next={...task,version:task.version+1}
    tasks.put(next,id);books.put({...meta,progress:task.done,touched:Date.now()},id)
    return next
  },'readwrite')
}
export async function balance(reference){
  return transact(['stock'],async({stock})=>(await result(stock.get(reference)))||{items:{},version:0})
}
export async function recent(reference){
  return transact(['journal'],({journal})=>new Promise((resolve,reject)=>{
    const r=journal.openCursor(IDBKeyRange.bound([reference,0],[reference,Number.MAX_SAFE_INTEGER]),'prev')
    const list=[]
    r.onerror=()=>reject(r.error)
    r.onsuccess=()=>{
      const c=r.result
      if(!c||list.length===30)return resolve(list)
      list.push(c.value);c.continue()
    }
  }))
}
export function adjust(reference,previous,code,amount,reason){
  check(amount===null||Number.isSafeInteger(amount)&&amount>=0&&amount<=999999999,'数量应是 0 到 999999999 的整数')
  return transact(['stock','journal'],async({stock,journal})=>{
    const old=await result(stock.get(reference))
    check((old?.version??0)===previous.version,stale)
    const before=old?.items[code]??null
    check(before!==amount,'数量没有变化')
    const version=previous.version+1
    const next={version,items:{...old?.items,[code]:amount}}
    stock.put(next,reference)
    journal.add({version,code,before,amount,time:Date.now(),reason},[reference,version])
    return next
  },'readwrite')
}
