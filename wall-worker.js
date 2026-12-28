// One palette for the whole mural, overlapping crops to avoid a visible seam at tile edges.
// This worker only receives sampled pixels. No original file, network or filesystem access.
import {photoCandidate,photoStyle} from './photo.js'

function region(image,x,y,w,h){
  const data=new Uint8ClampedArray(w*h*4)
  for(let r=0;r<h;r++){
    const start=((y+r)*image.width+x)*4
    data.set(image.data.subarray(start,start+w*4),r*w*4)
  }
  return {width:w,height:h,data}
}

self.onmessage=({data:{source,thumbnail,palette,budget,speckles,mode}})=>{
  try{
    const {width:w,height:h}=source
    if(w>1040||h>1040||w<1||h<1)throw Error('拼豆墙尺寸超限')
    // Sparse cutouts can vanish in a small thumbnail. Retain representative opaque samples.
    let seen=0
    for(let i=3;i<thumbnail.data.length;i+=4)if(thumbnail.data[i]>=144)seen++
    if(!seen){
      for(let i=0,n=0;i<source.data.length&&n<thumbnail.data.length;i+=4){
        if(source.data[i+3]<144)continue
        thumbnail.data.set(source.data.subarray(i,i+4),n);n+=4
      }
    }
    const selected=budget===palette.length?palette.map((_,id)=>id):
      photoCandidate(thumbnail,palette,{budget,speckles:0}).used.map(([id])=>id).sort((a,b)=>a-b)
    const local=selected.map(id=>palette[id])
    const ids=new Uint16Array(w*h)
    const size=186,total=Math.ceil(w/size)*Math.ceil(h/size)
    let done=0,count=0
    for(let y=0;y<h;y+=size)for(let x=0;x<w;x+=size){
      const l=Math.max(0,x-3),t=Math.max(0,y-3)
      const right=Math.min(w,x+size),bottom=Math.min(h,y+size)
      const a=Math.min(w,right+3)-l,b=Math.min(h,bottom+3)-t
      const part=region(source,l,t,a,b)
      if(part.data.some((v,i)=>i%4===3&&v>=144)){
        const rows=photoCandidate(part,local,{budget:local.length,speckles,mode,...photoStyle(mode)}).project.matrix
        for(let r=y;r<bottom;r++)for(let c=x;c<right;c++){
          const idx=rows[r-t][c-l]
          if(idx!==null){ids[r*w+c]=selected[idx]+1;count++}
        }
      }
      self.postMessage({done:++done,total})
    }
    if(!count)throw Error('取景中没有可制作的像素')
    self.postMessage({ids,first:selected[0]},[ids.buffer])
  }catch(e){self.postMessage({error:e.message||'大图配色失败'})}
}
