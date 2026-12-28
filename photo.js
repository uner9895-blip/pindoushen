// Private website adapter of our offline photo kernel, android/atelier/atelier-photo-core.js
// c507d5ed660fbda620176cda09620cbff452ced7. Pure sampling, fitting and cleanup only.
// The curator supplies a digest-checked PDS table. A reference code is NOT a verified physical bead.
import {assert,checkColor,fresh,identity,stats,validate} from './model.js?g6'

const positive=n=>Number.isInteger(n)&&n>0
const clamp=(n,min,max)=>Math.min(Math.max(n,min),max)
const linear=Float64Array.from({length:256},(_,i)=>{
 const v=i/255
 return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
})
const transform=v=>v>.008856?Math.cbrt(v):7.787*v+16/116

export function photoLab(red,green,blue){
 const r=linear[red],g=linear[green],b=linear[blue]
 const x=transform((.4124564*r+.3575761*g+.1804375*b)/.95047)
 const y=transform(.2126729*r+.7151522*g+.072175*b)
 const z=transform((.0193339*r+.119192*g+.9503041*b)/1.08883)
 return [116*y-16,500*(x-y),200*(y-z)]
}

const separation=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
const labHex=hex=>photoLab(...hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)))

function matchingCost(sample,color){
 const dl=sample[0]-color[0],da=sample[1]-color[1],db=sample[2]-color[2]
 const dc=sample[3]-color[3]
 const hue=Math.max(0,da*da+db*db-dc*dc)
 const chroma=Math.max(0,color[3]-sample[3]-3)
 return 1.1*dl*dl+dc*dc+1.35*hue+(sample[3]<12?.46:0)*chroma*chroma
}

function detailToneCost(sample,color){
 // Where dark pigments are sparse, prefer retaining a real chromatic tone over flattening it into black.
 const base=matchingCost(sample,color),shadow=clamp((23-sample[0])/10,0,1)
 if(!shadow||sample[3]<=3)return base
 const alignedChroma=(sample[1]*color[1]+sample[2]*color[2])/sample[3]
 const lostChroma=Math.max(0,sample[3]*.82-Math.max(0,alignedChroma)-2)
 return base+2.4*shadow*lostChroma*lostChroma
}

const withChroma=lab=>[...lab,Math.hypot(lab[1],lab[2])]

export function photoCrop(w,h,{aspect=w/h,zoom=1,panX=.5,panY=.5}={}){
 assert(positive(w)&&positive(h)&&Number.isFinite(aspect)&&aspect>0&&Number.isFinite(zoom)&&zoom>=1&&
  Number.isFinite(panX)&&Number.isFinite(panY),'裁切参数无效')
 const width=Math.min(w,h*aspect)/zoom,height=width/aspect
 return {x:(w-width)*clamp(panX,0,1),y:(h-height)*clamp(panY,0,1),width,height}
}

export function photoGrid(crop,longest,options){
 const limit=options?.mural===true?1040:256
 assert(Number.isInteger(longest)&&longest>=1&&longest<=limit&&crop.width>0&&crop.height>0,'最长边须为 1–'+limit+' 格')
 const ratio=crop.width/crop.height
 return ratio>=1?{w:longest,h:Math.max(1,Math.round(longest/ratio))}:
  {w:Math.max(1,Math.round(longest*ratio)),h:longest}
}

const neighbors=(x,y,w,h)=>{
 const i=y*w+x,list=[]
 if(x>0)list.push(i-1)
 if(x+1<w)list.push(i+1)
 if(y>0)list.push(i-w)
 if(y+1<h)list.push(i+w)
 return list
}

function protectedCells(w,h,region){
 const mask=new Uint8Array(w*h)
 if(!region)return mask
 const left=Math.min(region.left,region.right),right=Math.max(region.left,region.right)
 const top=Math.min(region.top,region.bottom),bottom=Math.max(region.top,region.bottom)
 assert([left,right,top,bottom].every(Number.isFinite),'主体保护区域无效')
 for(let y=0;y<h;y++){
  if((y+.5)/h<top||(y+.5)/h>bottom)continue
  for(let x=0;x<w;x++)if((x+.5)/w>=left&&(x+.5)/w<=right)mask[y*w+x]=1
 }
 return mask
}

function edgeBackground(labs,w,h,mask,tolerance,seed){
 const queue=[],tested=new Uint8Array(w*h),limit=tolerance*tolerance
 const x=clamp(Math.floor(seed.x*w),0,w-1),y=clamp(Math.floor(seed.y*h),0,h-1)
 const reference=labs[y*w+x]
 if(!reference)return queue
 function enqueue(at){
  if(tested[at]||mask[at]||!labs[at])return
  tested[at]=1
  if(separation(labs[at],reference)<=limit)queue.push(at)
 }
 for(let column=0;column<w;column++){enqueue(column);enqueue((h-1)*w+column)}
 for(let row=0;row<h;row++){enqueue(row*w);enqueue(row*w+w-1)}
 for(let i=0;i<queue.length;i++){
  const at=queue[i]
  for(const adjacent of neighbors(at%w,Math.floor(at/w),w,h))enqueue(adjacent)
 }
 return queue
}

function paletteSet(palette){
 assert(Array.isArray(palette)&&palette.length>0,'没有可用参考色板')
 const seen=new Set()
 for(const c of palette){
  checkColor(c)
  assert(c.paletteId==='PDS'&&c.version==='1.0'&&c.membership==='CORE221'&&!seen.has(identity(c)),'自动配色只用固定基础色，色号不得重复')
  seen.add(identity(c))
 }
 return palette.map(c=>withChroma(labHex(c.previewHEX)))
}

function nearest(sample,palette,choices,dist=separation){
 let found=choices?choices[0]:0,best=Infinity
 for(let i=0;i<(choices?.length??palette.length);i++){
  const id=choices?choices[i]:i,d=dist(sample,palette[id])
  if(d<best){best=d;found=id}
 }
 return found
}

function chooseBudget(labs,weights,palette,budget,cost){
 const counts=new Float64Array(palette.length)
 const totals=Array.from({length:palette.length},()=>[0,0,0])
 for(let i=0;i<labs.length;i++){
  const lab=labs[i]
  if(!lab)continue
  const id=nearest(lab,palette,undefined,cost),weight=weights[i]
  counts[id]+=weight
  for(let k=0;k<3;k++)totals[id][k]+=lab[k]*weight
 }
 const groups=Array.from(counts,(_,i)=>i).filter(i=>counts[i]>0)
 if(groups.length<=budget)return groups
 // Retain the actual sample tones in palette selection, even when the nearest chip has a visible hue shift.
 const means=groups.map(i=>withChroma(totals[i].map(v=>v/counts[i])))
 const work=groups.map(id=>means.map(lab=>cost(lab,palette[id])))
 const best=new Float64Array(groups.length).fill(Infinity),picked=[]
 const used=new Set()
 for(let step=0;step<budget;step++){
  let winner=0,score=Infinity
  for(let candidate=0;candidate<groups.length;candidate++){
   if(used.has(candidate))continue
   let error=0
   for(let i=0;i<groups.length;i++)error+=counts[groups[i]]*Math.min(best[i],work[candidate][i])
   if(error<score){score=error;winner=candidate}
  }
  used.add(winner);picked.push(groups[winner])
  for(let i=0;i<groups.length;i++)best[i]=Math.min(best[i],work[winner][i])
 }
 return picked.sort((a,b)=>a-b)
}

// The strips span a 3 × 3 subcell, so one bright or dark sample cannot invent a stroke.
const sampleStrips=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]

function subcellDetails(samples,base,w,h){
 const data=samples.data,width=samples.width
 const lights=new Float32Array(9),indices=new Uint32Array(9)
 const targets=Array(w*h).fill(null)
 for(let at=0;at<base.length;at++){
  if(!base[at])continue
  const x=at%w,y=Math.floor(at/w)
  let total=0,opaque=true
  for(let index=0;index<9;index++){
   const i=((y*3+Math.floor(index/3))*width+x*3+index%3)*4
   if(data[i+3]<248){opaque=false;break}
   indices[index]=i
   const light=.2126729*linear[data[i]]+.7151522*linear[data[i+1]]+.072175*linear[data[i+2]]
   lights[index]=116*transform(light)-16
   total+=lights[index]
  }
  if(!opaque)continue
  let best=0,strip=null
  for(const [a,b,c] of sampleStrips){
   const lo=Math.min(lights[a],lights[b],lights[c]),hi=Math.max(lights[a],lights[b],lights[c])
   const sum=lights[a]+lights[b]+lights[c]
   const difference=Math.abs(sum/3-(total-sum)/6)
   const coherence=difference-2*(hi-lo)
   if(coherence>best&&coherence>=13){best=coherence;strip=[a,b,c]}
  }
  if(!strip)continue
  const tone=[0,0,0]
  for(const index of strip){
   const i=indices[index]
   const lab=photoLab(data[i],data[i+1],data[i+2])
   for(let c=0;c<3;c++)tone[c]+=lab[c]/3
  }
  const deviation=tone[0]-base[at][0]
  if(Math.abs(deviation)>=7)targets[at]={tone,deviation}
 }
 return targets
}

function detailBlend(targets,at,w,h,detail,protectedCell){
 const target=targets[at]
 if(!target)return 0
 const x=at%w,y=Math.floor(at/w)
 const continuous=[...neighbors(x,y,w,h),...gatherDiagonal(x,y,w,h)].some(adjacent=>{
  const other=targets[adjacent]
  return other&&other.deviation*target.deviation>0&&separation(other.tone,target.tone)<=18**2
 })
 // A small isolated highlight may be intentional inside an explicitly protected subject.
 return continuous?detail*.66:protectedCell?detail*.23:0
}

// Work in perceptual lightness. Preserve transparency and avoid dark halos
// at a silhouette. The standard profile is the original pipeline.
export function photoStyle(mode='balanced'){
 if(mode==='fine')return {detail:1,outline:.60}
 if(mode==='soft')return {detail:.21,outline:.05}
 if(mode==='pixel')return {detail:0,outline:0,speckles:0}
 return {}
}

function adjustTones(labs,w,h,mode){
 if(mode!=='fine'&&mode!=='soft')return
 const input=labs.slice()
 for(let i=0;i<input.length;i++){
   const self=input[i]
   if(!self)continue
   const x=i%w,y=Math.floor(i/w),sum=[0,0,0]
   let mass=0
   // Smooth compression noise within one tone family, without sampling
   // across an eye line, a transparent cutout or a distant colour.
   for(let b=Math.max(0,y-2);b<=Math.min(y+2,h-1);b++)
     for(let a=Math.max(0,x-2);a<=Math.min(w-1,x+2);a++){
       const v=input[b*w+a]
       if(!v)continue
       const ds=(a-x)**2+(b-y)**2,delta=separation(self,v)
       const strength=1/(1+ds*.58+delta/(mode==='soft'?72:250))**2
       mass+=strength
       for(let z=0;z<3;z++)sum[z]+=strength*v[z]
     }
   for(let j=0;j<3;j++)sum[j]/=mass
   if(mode==='soft')labs[i]=sum
   else{
     const edge=self[0]-sum[0]
     const highpass=Math.sign(edge)*Math.max(0,Math.abs(edge)-1.4)
     labs[i]=[clamp(self[0]+clamp(highpass*.9,-6,6),0,100),self[1],self[2]]
   }
 }
}

function prepareCells(image,{detail,outline,protection,background,tolerance,seed,detailSamples,mode}){
 const w=image.width,h=image.height,rgba=image.data
 const original=Array(w*h).fill(null),weights=new Float64Array(w*h).fill(1)
 const mask=protectedCells(w,h,protection)
 for(let i=0;i<original.length;i++){
  const at=i*4
  if(rgba[at+3]>=144)original[i]=photoLab(rgba[at],rgba[at+1],rgba[at+2])
 }
 const removed=background==='edge'?edgeBackground(original,w,h,mask,tolerance,seed):[]
 for(const at of removed)original[at]=null
 adjustTones(original,w,h,mode)
 const structure=detailSamples&&detail>0?subcellDetails(detailSamples,original,w,h):null
 const detailMask=new Uint8Array(w*h)
 const labs=original.map((lab,at)=>{
  if(!lab)return null
  const adjacent=neighbors(at%w,Math.floor(at/w),w,h).filter(i=>original[i])
  weights[at]=(mask[at]?2.5:1)+.35*Math.min(1,Math.hypot(lab[1],lab[2])/45)
  if(!adjacent.length)return withChroma(lab)
  const near=[0,0,0]
  let support=0,luminance=0
  for(const i of adjacent){
   const weight=1/(1+separation(lab,original[i])/196)
   luminance+=original[i][0]/adjacent.length
   support+=weight
   for(let p=0;p<3;p++)near[p]+=original[i][p]*weight
  }
  const contrast=lab[0]-luminance,edge=clamp(Math.abs(contrast)/24,0,1)
  weights[at]+=edge*outline*1.5
  const smoothing=mode==='pixel'?0:(1-detail)*(mask[at]?.12:.55)*(1-edge)
  const blended=[
   clamp(lab[0]+(near[0]/support-lab[0])*smoothing+clamp(contrast*.42*outline,-14,14),0,100),
   lab[1]+(near[1]/support-lab[1])*smoothing,lab[2]+(near[2]/support-lab[2])*smoothing
  ]
  const focus=structure?detailBlend(structure,at,w,h,detail,mask[at]):0
  if(focus){
   const {tone}=structure[at]
   for(let c=0;c<3;c++)blended[c]+=(tone[c]-blended[c])*focus
   weights[at]+=focus*(mask[at]?3:2)
   if(focus>=.35)detailMask[at]=1
  }
  return withChroma(blended)
 })
 return {labs,original,weights,mask,detailMask,removed:removed.length}
}

function gatherDiagonal(x,y,w,h){
 const diagonal=[]
 for(const dy of [-1,1])for(const dx of [-1,1]){
  const col=x+dx,row=y+dy
  if(col>=0&&col<w&&row>=0&&row<h)diagonal.push(row*w+col)
 }
 return diagonal
}

function cleanupSpeckles(colors,labs,original,palette,w,h,mask,detailMask,strength,cost){
 if(!strength)return {colors,cleaned:0}
 const next=colors.slice()
 const colorLimit=(6+18*strength)**2,penalty=(3+16*strength)**2
 let cleaned=0
 for(let i=0;i<colors.length;i++){
  const id=colors[i]
  if(id===null||mask[i]||detailMask[i])continue
  const x=i%w,y=Math.floor(i/w),adjacent=neighbors(x,y,w,h)
  if(adjacent.some(at=>colors[at]===id)||gatherDiagonal(x,y,w,h).some(at=>colors[at]===id))continue
  const supported=new Map()
  for(const at of adjacent){
   const alternative=colors[at]
   if(alternative!==null&&separation(original[i],original[at])<=colorLimit)
    supported.set(alternative,(supported.get(alternative)||0)+1)
  }
  let replacement=id,best=cost(labs[i],palette[id])+penalty
  for(const [alternative,count] of supported){
   if(count<2)continue
   const error=cost(labs[i],palette[alternative])
   if(error<best){best=error;replacement=alternative}
  }
  if(replacement!==id){next[i]=replacement;cleaned++}
 }
 return {colors:next,cleaned}
}

export function photoCandidate(image,palette,{
 title='照片候选',budget=16,detail=.75,outline=.18,speckles=.45,background='preserve',tolerance=14,seed={x:0,y:0},protection=null,
 paletteLabel='',reference='',crop=null,sourceName='',detailSamples=null,mode='balanced'
}={}){
 const {width:w,height:h,data}=image
 assert(positive(w)&&positive(h)&&w<=256&&h<=256&&data.length===w*h*4,'照片采样尺寸无效')
 assert(positive(budget)&&budget<=221,'色数预算须为 1–221')
 assert([detail,outline,speckles].every(x=>Number.isFinite(x)&&x>=0&&x<=1),'轮廓、细节或杂点设置无效')
 assert(['preserve','edge'].includes(background)&&Number.isFinite(tolerance)&&tolerance>=0&&tolerance<=45&&
  Number.isFinite(seed?.x)&&Number.isFinite(seed?.y),'背景设置无效')
 if(detailSamples)assert(detailSamples.width===w*3&&detailSamples.height===h*3&&
  detailSamples.data?.length===w*h*36,'亚格采样尺寸无效')
 const slots=paletteSet(palette)
 const {labs,original,weights,mask,detailMask,removed}=prepareCells(image,{detail,outline,protection,background,tolerance,seed,detailSamples,mode})
 assert(labs.some(Boolean),'构图中没有要保留的像素，请检查裁切或背景设置')
 const cost=detailSamples&&detail>0?detailToneCost:matchingCost
 const allowed=chooseBudget(labs,weights,slots,budget,cost)
 const mapped=labs.map(sample=>sample?nearest(sample,slots,allowed,cost):null)
 const {colors,cleaned}=cleanupSpeckles(mapped,labs,original,slots,w,h,mask,detailMask,speckles,cost)
 const matrix=Array.from({length:h},(_,y)=>colors.slice(y*w,(y+1)*w))
 const project=fresh(w,h)
 Object.assign(project,{title,matrix,palette:palette.map(c=>({...c})),reference,selected:allowed[0],
  photoCandidate:{source:'photo',state:'unreviewed',sourceName,paletteLabel,crop,budget,detail,outline,speckles,background,tolerance,
   seed,protection}})
 return {project:validate(project),mask,removed,cleaned,used:paletteUsage(project)}
}

export function paletteUsage(project){
 return [...stats(project)].filter(([id])=>id!==null).sort((a,b)=>b[1]-a[1]||a[0]-b[0])
}
