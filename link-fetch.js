// Explicit user action only. No cookies, referrer, proxy, redirects, or page scripts.
import {extractLink} from './intake.js'
self.onmessage=async({data})=>{
  try{
    const {url,platform}=extractLink(data)
    if(platform)throw Error('请在原帖保存图片后导入')
    let response
    try{response=await fetch(url,{credentials:'omit',redirect:'error',mode:'cors',referrerPolicy:'no-referrer',cache:'no-store'})}
    catch{throw Error('来源没有开放读取、发生跳转或网络不可用。请保存后选图。')}
    if(!response.ok||!response.body)throw Error('来源暂时打不开，请确认链接可以直接访问')
    const type=response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
    const name=new URL(url).pathname.split('/').at(-1)
    const image={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[type]
    const structured=/\.(json|csv|zip)$/i.exec(name)?.[1].toLowerCase()
    const ext=image||structured||({'application/zip':'zip','application/json':'json','text/csv':'csv'})[type]
    if(!ext||['text/html','image/svg+xml','application/xhtml+xml'].includes(type)){
      await response.body.cancel();throw Error('这是网页或暂不支持的文件。请打开原帖，保存图片后导入。')
    }
    const max=(image?36:ext==='zip'?96:12)*1024**2
    const reader=response.body.getReader(),pieces=[]
    let sum=0
    if(+response.headers.get('Content-Length')>max){await reader.cancel();throw Error('文件过大，请换小一些的原件。')}
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      sum+=value.byteLength
      if(sum>max){await reader.cancel();throw Error('文件过大，已停止读取。')}
      pieces.push(value)
    }
    if(!sum)throw Error('文件为空')
    self.postMessage({file:new File(pieces,((name||'链接图纸').replace(/\.[^.]+$/,'').slice(0,50)||'图纸')+'.'+ext,{type:image?type:'application/octet-stream'})})
  }catch(e){self.postMessage({error:e.message})}
}
