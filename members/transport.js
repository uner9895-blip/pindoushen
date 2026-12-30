// No cloud credentials here. The only client secret is the expiring, revocable login session.
import {endpoint} from './endpoint.js'
const tokenName='pds:member:session:1',cache=new Map()
let token='',inventory
try{token=sessionStorage.getItem(tokenName)||''}catch{}
function remember(value){
  token=value||''
  try{if(token)sessionStorage.setItem(tokenName,token);else sessionStorage.removeItem(tokenName)}catch{}
}
let frame
async function callCloud(request,signal){
  if(!frame){
    frame=document.createElement('iframe')
    frame.title='拼豆神会员连接'
    frame.hidden=true
    frame.referrerPolicy='no-referrer'
    frame.src='./members/bridge/index.html'
    document.body.append(frame)
  }
  const f=frame
  for(let i=0;!f.contentWindow?.pdsMemberCall;i++){
    if(i>=180||signal.aborted||!f.isConnected){
      if(frame===f){frame.remove();frame=null}
      throw Error('连接超时')
    }
    await new Promise(resolve=>setTimeout(resolve,60))
  }
  const result=await Promise.race([
    f.contentWindow.pdsMemberCall(request),
    new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('连接超时')),{once:true}))
  ])
  if(!Number.isInteger(result?.status)||!result.data)throw Error('响应不完整')
  return result
}
async function rpc(action,fields={}){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000)
  const sentToken=token
  let response,data
  try{
    if(endpoint==='uniCloud'){
      const result=await callCloud({...fields,action,token},controller.signal)
      data=result.data
      response={status:result.status,ok:result.status===200}
    }else{
      response=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',redirect:'error',
        cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...fields,action,token}),signal:controller.signal})
      data=await response.json()
    }
  }catch{throw Error('暂时连不上会员服务，请稍后重试。')}
  finally{clearTimeout(timer)}
  if(!response.ok||data.error){
    if(response.status===401&&sentToken===token&&token&&!['register','start','login','reset'].includes(action)){
      remember('')
      window.dispatchEvent(new Event('pds-session-expired'))
      if(action==='me'||action==='daily')return rpc(action)
    }
    throw Error(data.error||'服务暂时不可用，请稍后再试')
  }
  if(sentToken!==token)throw Error('账号已切换，请重新操作')
  if(['register','login'].includes(action)){
    if(!data.token)throw Error('登录未完成，请重新登录')
    remember(data.token)
  }
  if(action==='logout'||action==='reset')remember('')
  return data
}
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const hex=data=>Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('')
const digest=async data=>hex(await crypto.subtle.digest('SHA-256',data))
async function checked(data,sha){
  if(await digest(data)!==sha)throw Error('图纸校验失败，请联系站主核对下载记录')
  return new Blob([data],{type:'image/png'})
}
async function chart(id,action){
  if(!crypto.subtle)throw Error('请用新版浏览器的 HTTPS 页面打开图纸馆')
  if(!/^\d{3}-(normal|mirror|list)\.png$/.test(id))throw Error('作品编号无效')
  inventory??=fetch('./members/files.json',{cache:'no-cache'}).then(r=>r.json()).catch(()=>{inventory=null;throw Error('请刷新图纸馆')})
  const item=(await inventory)[id]
  if(!item)throw Error('作品已更新，请刷新')
  const res=await fetch('./sealed/'+id+'.bin',{cache:'no-cache',redirect:'error'})
  if(!res.ok)throw Error('未读取到文件，本次没有扣下载次数')
  const sealed=new Uint8Array(await res.arrayBuffer())
  if(await digest(sealed)!==item.sealed)throw Error('文件版本已改变，请刷新图纸馆')
  const grant=await rpc(action,{id,sha:item.sha})
  const k=await crypto.subtle.importKey('raw',Uint8Array.from(grant.unlock.match(/../g),s=>parseInt(s,16)),'AES-GCM',false,['decrypt'])
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(0,12),additionalData:new TextEncoder().encode(id)},k,sealed.subarray(12))
  if(plain.byteLength!==grant.bytes)throw Error('文件不完整')
  return checked(plain,grant.sha)
}
async function post(id,action){
  const first=await rpc(action,{id,part:0}),parts=[bytes(first.part)]
  for(let i=1;i<first.parts;i++){
    const next=await rpc(action,{id,part:i,ticket:first.ticket})
    if(next.sha!==first.sha||next.parts!==first.parts)throw Error('稿件已更新，请重新打开')
    parts.push(bytes(next.part))
  }
  return checked(await new Blob(parts).arrayBuffer(),first.sha)
}
export const rememberCover=p=>cache.set(p.id,'data:image/png;base64,'+p.thumb)
export const thumbnail=id=>cache.get(id)||''
export const image=id=>id.startsWith('sub_')?post(id,'image'):chart(id,'image')
export const response=async id=>new Response(await image(id.split('/').at(-1)),{headers:{'Content-Type':'image/png'}})
export async function save(id,name){
  const data=id.startsWith('sub_')?await post(id,'download'):await chart(id,'file')
  const a=document.createElement('a')
  const url=URL.createObjectURL(data)
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
async function submit({title,summary,png,permission},say){
  const pending=await rpc('submit/pending')
  if(pending.id){
    if(!window.confirm('上次上传中断，尚未交审核。要放弃未上传完成的文件并提交当前图片吗？'))throw Error('已保留上次未完成的投稿')
    await rpc('submit/cancel',{id:pending.id})
  }
  const bytes=png.length*3/4-(png.endsWith('==')?2:png.endsWith('=')?1:0)
  const {id,partSize}=await rpc('submit/start',{title,summary,permission,bytes})
  const size=partSize*4/3
  try{
    for(let i=0;i*size<png.length;i++){
      say('正在上传 '+(i+1)+' / '+Math.ceil(png.length/size))
      await rpc('submit/part',{id,part:i,data:png.slice(i*size,i*size+size)})
    }
    say('正在检查图片…')
    return await rpc('submit/finish',{id})
  }catch(e){await rpc('submit/cancel',{id}).catch(()=>{});throw e}
}
export async function request(path,fields,blob,say){
  const [op,search]=path.split('?'),query=Object.fromEntries(new URLSearchParams(search))
  if(op==='submit')return submit(fields,say)
  if(blob&&op==='manage/image')return post(query.id,op)
  const payload={...query,...fields}
  if(fields?.action)payload.change=fields.action
  const data=await rpc(op==='email/start'?'start':op,payload)
  if(['wall','author','space'].includes(op))for(const p of data.items)cache.set(p.id,'data:image/png;base64,'+p.thumb)
  return data
}
