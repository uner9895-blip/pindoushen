import {labelInk} from './model.js?g6'
// Digital charts only. Never treat the nearest swatch as a decoded character.
const check=(v,msg)=>{if(!v)throw Error(msg)}
function bounds(bitmap){
  const {width:w,height:h}=bitmap
  // Locate horizontal rules in strips. Long tables below a chart must not vote
  // for vertical grid lines or require a full second bitmap in memory.
  const themed=new Uint32Array(h),dark=new Uint32Array(h)
  const strip=new OffscreenCanvas(w,192),ctx=strip.getContext('2d',{willReadFrequently:true})
  for(let y=0;y<h;y+=192){
    const n=Math.min(192,h-y)
    ctx.clearRect(0,0,w,n);ctx.drawImage(bitmap,0,y,w,n,0,0,w,n)
    const values=ctx.getImageData(0,0,w,n).data
    for(let j=0;j<n;j++)for(let i=0;i<w;i+=2){
      const k=4*(j*w+i)
      if(values[k+3]<200)continue
      const r=values[k],g=values[k+1],b=values[k+2]
      if(Math.abs(r-28)+Math.abs(g-50)+Math.abs(b-53)<28)themed[y+j]++
      if(Math.max(r,g,b)<90)dark[y+j]++
    }
  }
  function detect(theme){
    const hor=theme?themed:dark,ver=new Uint32Array(w)
    function outer(hist){
      const peak=hist.reduce((a,b)=>Math.max(a,b),0)
      if(peak<40)return null
      const lines=[]
      for(let i=0;i<hist.length;){
        if(hist[i]<peak*.88){i++;continue}
        const start=i++
        while(i<hist.length&&hist[i]>=peak*.88)i++
        if(i-start<=8)lines.push(Math.round((start+i)/2))
      }
      return lines.length>1?[lines[0],lines.at(-1)]:null
    }
    const y=outer(hor)
    if(!y)return null
    for(let top=y[0];top<y[1];top+=192){
      const n=Math.min(192,y[1]-top)
      ctx.clearRect(0,0,w,n);ctx.drawImage(bitmap,0,top,w,n,0,0,w,n)
      const a=ctx.getImageData(0,0,w,n).data
      for(let j=0;j<n;j+=2)for(let i=0;i<w;i++){
        const k=4*(j*w+i)
        if(a[k+3]<200)continue
        if(theme?Math.abs(a[k]-28)+Math.abs(a[k+1]-50)+Math.abs(a[k+2]-53)<28:Math.max(a[k],a[k+1],a[k+2])<90)ver[i]++
      }
    }
    const x=outer(ver)
    if(!x)return null
    return {x:x[0],y:y[0],width:x[1]-x[0],height:y[1]-y[0]}
  }
  return detect(true)||detect(false)
}

function infer(image,b){
  const {width:w,data:a}=image
  // Projection profiles are scored separately so an accidental harmonic must fit both axes.
  function profile(horizontal){
    const len=horizontal?b.width:b.height,other=horizontal?b.height:b.width
    const hist=new Float32Array(len),jump=horizontal?4:w*4
    for(let i=3;i<len-3;i++){
      let score=0
      for(let j=3;j<other-3;j+=Math.max(1,Math.floor(other/400))){
        const k=4*((b.y+(horizontal?j:i))*w+b.x+(horizontal?i:j))
        const a0=a[k+1-jump*3],a1=a[k+1-jump],a2=a[k+1],a3=a[k+1+jump*2]
        const contrast=Math.abs(a0-a1)+Math.abs(a3-a2)
        score+=Math.min(1,contrast/23)
      }
      hist[i]=score
    }
    const peak=hist.reduce((a,b)=>Math.max(a,b),0)
    if(peak<3)return []
    const choices=[]
    for(let n=3;n<=Math.min(208,len/14);n++){
      const pitch=len/n
      if(pitch>150)continue
      let good=0,excess=0
      for(let j=1;j<n;j++){
        const at=Math.round(j*pitch)
        const line=Math.max(hist[at-1],hist[at],hist[at+1])
        const shoulder=(hist[at-4]+hist[at+4])/2
        if(line>peak*.15&&line>shoulder*1.12)good++
        excess+=Math.max(0,line-shoulder)/peak
      }
      if(good/(n-1)>=.75)choices.push({pitch,n,score:(good+.3*excess)/Math.sqrt(n-1)})
    }
    return choices
  }
  let best
  for(const x of profile(true))for(const y of profile(false)){
    const skew=Math.abs(Math.log(x.pitch/y.pitch))
    if(skew>.035)continue
    // Test the gutters between letters, not the centre of each printed label.
    // Repeated two-character codes can otherwise look like two grid pitches.
    const coverage=(v,n,m)=>{
      let support=0
      for(let i=1;i<n;i++){
        let good=0,count=0
        for(let j=0;j<m;j+=Math.max(1,Math.floor(m/50))){
          const x=b.x+Math.round((v?i:j+.14)*b.width/(v?n:m))
          const y=b.y+Math.round((v?j+.14:i)*b.height/(v?m:n))
          const k=(y*w+x)*4+1,s=v?4:w*4
          good+=Math.max(Math.abs(a[k]-a[k+2*s]),Math.abs(a[k-s]-a[k-3*s]))>=4
          count++
        }
        if(good>=count*.55)support++
      }
      return support/(n-1)
    }
    const strength=Math.min(coverage(true,x.n,y.n),coverage(false,y.n,x.n))
    const score=x.score*y.score*strength**3/(1+skew*8)
    if(strength>=.65&&(!best||score>best.score))best={w:x.n,h:y.n,score}
  }
  if(!best)return null
  return {...b,cols:best.w,rows:best.h}
}

function labels(palette,size,nominal){
  const scaled=nominal>size&&nominal<=size*2
  const print=scaled?new OffscreenCanvas(nominal,nominal):null
  const ink=print?.getContext('2d',{alpha:false,willReadFrequently:true})
  if(ink){ink.textBaseline='middle';ink.textAlign='center'}
  const surface=new OffscreenCanvas(size,size),c=surface.getContext('2d',{willReadFrequently:true,alpha:false})
  c.textBaseline='middle';c.textAlign='center';c.fillStyle='#000'
  const shapes=[],exact=new Map()
  const refs=new Map(palette.map(c=>[c.code,c.previewHEX]))
  const names=palette.map(c=>c.code)
  const negative=['A0','B0','H0','H99','B99','X1','X2','X3','XX','0','1','10','99','?']
  // Match browser text rasterization on the opaque sheets emitted by the print room.
  // Single-cell transparent canvases can use different antialiasing and subpixel positions.
  const count=Math.ceil(Math.sqrt(palette.length)),atlas=new OffscreenCanvas(count*size,count*size)
  const g=atlas.getContext('2d',{alpha:false})
  g.textBaseline='middle';g.textAlign='center'
  palette.forEach(({code,previewHEX},i)=>{
    const x=i%count*size,y=Math.floor(i/count)*size
    g.fillStyle=previewHEX;g.fillRect(x,y,size,size)
    const px=Math.floor((code.length===2?.52:code.length===3?.41:.30)*size)
    g.font='700 '+px+'px Arial,sans-serif';g.fillStyle=labelInk(previewHEX)==='#fff'?'#fff':'#0a0b0d'
    g.fillText(code,x+size/2,y+size/2+1)
  })
  const data=g.getImageData(0,0,atlas.width,atlas.height).data
  palette.forEach(({code},i)=>{
    const values=new Uint8ClampedArray(size*size*4),x=i%count*size,y=Math.floor(i/count)*size
    for(let r=0;r<size;r++){
      const k=((r+y)*atlas.width+x)*4
      values.set(data.subarray(k,k+size*4),r*size*4)
    }
    exact.set(code,values)
  })
  const family=['Arial,sans-serif','sans-serif']
  for(const code of new Set(names.concat(negative))){
    const unit=Math.floor((code.length===2?.52:code.length===3?.41:.3)*size)
    if(scaled){
      const bg=refs.get(code)||'#fff'
      ink.fillStyle=bg;ink.fillRect(0,0,nominal,nominal)
      ink.fillStyle=labelInk(bg)==='#fff'?'#fff':'#0a0b0d'
      ink.font='700 '+Math.floor((code.length===2?.52:code.length===3?.41:.3)*nominal)+'px Arial,sans-serif'
      ink.fillText(code,nominal/2,nominal/2+1)
    }
    for(let pass=0;pass<(scaled?13:4);pass++){
      const color=refs.get(code)||'#ffffff'
      c.fillStyle=color
      c.fillRect(0,0,size,size)
      c.fillStyle=labelInk(color)==='#fff'?'#fff':'#0a0b0d'
      c.font=(pass===1?'600 ':'700 ')+Math.max(6,unit)+'px '+family[pass%2]
      c.fillText(code,size/2+(pass===2?.5:0),size/2+(pass===1?0:1))
      // Match downsampled text at several subpixel phases; never relax confidence.
      if(pass>=4){
        const offset=pass-4
        c.drawImage(print,((offset%3)-1)*.5,(Math.floor(offset/3)-1)*.5,size,size)
      }
      const a=(pass===3&&exact.get(code))||c.getImageData(0,0,size,size).data,idx=[],val=[]
      const light=a[0]*.25+a[1]*.6+a[2]*.15
      const denom=Math.max(104,Math.abs(light-(light>125?11:255)))
      let total=0
      const pad=Math.max(3,Math.ceil(size*.09))
      for(let j=pad;j<size-pad;j++)for(let i=pad;i<size-pad;i++){
        const k=j*size+i
        const diff=Math.abs(a[k*4]*.25+a[k*4+1]*.6+a[k*4+2]*.15-light)
        const v=diff<21?0:Math.min(1,diff/denom)
        if(v>.04){idx.push(k);val.push(v);total+=v*v}
      }
      if(total)shapes.push({code,idx,val,norm:Math.sqrt(total)})
    }
  }
  return {shapes,exact}
}

function classify(image,box,palette){
  const {x,y,width,height,cols,rows}=box
  const cw=width/cols,ch=height/rows
  const size=Math.round(Math.min(90,cw,ch))
  const slots=new Map(),hexes=new Map()
  for(const c of palette){
    const color=parseInt(c.previewHEX.slice(1),16)
    slots.set(c.code,{rgb:[color>>>16,(color>>8)&255,color&255],color})
    hexes.set(color,(hexes.get(color)||0)+1)
  }
  const longest=Math.max(cols,rows),nominal=longest>130?25:longest>72?40:50
  const {shapes:fonts,exact}=labels(palette,size,nominal),cache=new Map()
  const {data:a,width:w}=image
  const pad=Math.max(3,Math.ceil(size*.09))
  const mask=new Float32Array(size*size)
  let serial=0
  function cell(left,top){
    const samples=[[],[],[]]
    let opacity=0
    for(const fx of [.17,.33,.5,.67,.83])for(const fy of [.16,.84]){
      const k=4*(Math.floor(top+ch*fy)*w+Math.floor(left+cw*fx))
      opacity+=a[k+3]
      for(let i=0;i<3;i++)samples[i].push(a[k+i])
    }
    if(opacity<80)return {why:'透明区域',blank:true}
    const rgb=samples.map(list=>list.sort((a,b)=>a-b)[5])
    const light=rgb[0]*.25+rgb[1]*.6+rgb[2]*.15
    const denominator=Math.max(104,Math.abs(light-(light>125?11:255)))
    let total=0,hash=2166136261
    for(let j=pad;j<size-pad;j++)for(let i=pad;i<size-pad;i++){
      const k=4*(Math.floor(top+(j+.5)*ch/size)*w+Math.floor(left+(i+.5)*cw/size))
      const delta=Math.abs(a[k]*.25+a[k+1]*.6+a[k+2]*.15-light)
      const v=delta<21?0:Math.min(1,delta/denominator)
      mask[j*size+i]=v;total+=v*v
      hash=Math.imul(hash^Math.round(v*255),16777619)
    }
    if(total<.15&&Math.min(...rgb)>=247)return {why:'白底无字，可能是空位或白豆',blank:true}
    if(total<3)return {why:'没有清晰编号'}
    // Hash only indexes the cache. Require the entire glyph to match before reuse.
    let entry=cache.get(hash)
    if(!entry||entry.norm!==total||!entry.mask.every((v,i)=>v===mask[i])){
      let first=0,second=0,topCode='',nextCode=''
      for(const glyph of fonts){
        let dot=0
        for(let t=0;t<glyph.idx.length;t++)dot+=mask[glyph.idx[t]]*glyph.val[t]
        const score=dot/glyph.norm/Math.sqrt(total)
        if(score>first){
          if(topCode!==glyph.code){second=first;nextCode=topCode}
          first=score;topCode=glyph.code
        }else if(score>second&&topCode!==glyph.code){second=score;nextCode=glyph.code}
      }
      entry={first,second,topCode,nextCode,norm:total,mask:mask.slice(),id:++serial}
      if(cache.size<900)cache.set(hash,entry)
    }
    const {first,second,topCode:code,nextCode}=entry
    const hints=first>.53?[code,nextCode].filter(x=>slots.has(x)):[]
    const c=slots.get(code),group=entry.id+'_'+rgb.join('_')
    // A lossless digital export can match its re-rendered foreground pixel for pixel.
    // This separate proof includes letter shapes and cannot accept a plain colour fill.
    const identical=()=>{
      if(!c||cw!==size||ch!==size||!Number.isInteger(left)||!Number.isInteger(top))return false
      const ideal=exact.get(code)
      for(let j=pad;j<size-pad;j++)for(let i=pad;i<size-pad;i++){
        const k=4*((top+j)*w+left+i),t=4*(j*size+i)
        for(let channel=0;channel<4;channel++)if(a[k+channel]!==ideal[t+channel])return false
      }
      return true
    }
    if(c&&first>=.9&&Math.hypot(...rgb.map((v,i)=>v-c.rgb[i]))>26)return {why:'文字和色样不符',hints,group}
    if(!c||first<.9||(first-second<.04&&!identical()))return {why:'字形相近或模糊',hints,group}
    if(hexes.get(c.color)>1)return {why:'多个色号共用色样',hints,group}
    return {code}
  }
  const cells=[]
  for(let r=0;r<rows;r++){
    for(let col=0;col<cols;col++)cells.push(cell(x+col*cw,y+r*ch))
    if(!(r%5))self.postMessage({done:r+1,total:rows})
  }
  return cells
}
self.onmessage=async({data:{bitmap,box,palette}})=>{
  try{
    const {width:w,height:h}=bitmap
    const frame=box||bounds(bitmap)
    if(!frame)return self.postMessage({error:'未能确定网格。请框选格子区域，输入列数和行数。'})
    check(frame.width*frame.height<=36000000,'格子区域过大，请选较小的分区图')
    const surface=new OffscreenCanvas(frame.width,frame.height),ctx=surface.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(bitmap,-frame.x,-frame.y);bitmap.close()
    const image=ctx.getImageData(0,0,frame.width,frame.height)
    surface.width=surface.height=1
    const local={...frame,x:0,y:0}
    const detected=box?local:infer(image,local)
    if(!detected)return self.postMessage({frame,error:'未能确定网格。请框选格子区域，输入列数和行数。'})
    const region={...detected,x:frame.x,y:frame.y}
    const {x,y,width,height,cols,rows}=region
    check(x>=0&&y>=0&&x+width<=w&&y+height<=h,'选区超出图片边界')
    check([cols,rows].every(n=>Number.isInteger(n)&&n>=1&&n<=208),'单张识别支持 1–208 行和列')
    const cw=width/cols,ch=height/rows
    check(Math.min(cw,ch)>=14,'每格至少需要 14 像素。请换用高清原图。')
    check(Math.abs(Math.log(cw/ch))<.12,'格子不是正方形，请检查选区和行列数')
    self.postMessage({region,cells:classify(image,detected,palette)})
  }catch(e){self.postMessage({error:e.message})}
}
