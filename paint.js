// Shared by the local curator and the in-browser print room. No network writes.
export async function paint({meta,rows,legend,direction,watermark,sheet=false,listOnly=false,asBlob=false,portable=false}){
  const {w,h,name,colors,beads}=meta
  const canvas=document.createElement('canvas')
  const palette=Object.fromEntries(legend.map(p=>[p.code,p.hex]))
  const mark=new Image()
  mark.src=watermark
  await mark.decode()
  const p=canvas.getContext('2d',{alpha:false})
  function rect(color,x,y,w,h){p.fillStyle=color;p.fillRect(x,y,w,h)}
  function circle(x,y,r,c){p.fillStyle=c;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill()}
  function label(message,x,y,size,opts={}){
    const {color='#213e3a',weight=500,align='left',type='"Microsoft YaHei",sans-serif'}=opts
    p.font=weight+' '+size+'px '+type
    p.fillStyle=color;p.textAlign=align;p.textBaseline='middle'
    p.fillText(message,x,y)
    if(opts.width && p.measureText(message).width>opts.width)throw Error('字宽超出 '+message)
  }
  function contrast(hex){
    const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    return .2126*r+.7152*g+.0722*b>.179?'#0a0b0d':'#fff'
  }
  let cover
  if(direction==='normal'&&!sheet){
    const d=18
    canvas.width=w*d;canvas.height=h*d
    rows.forEach((row,y)=>row.forEach((code,x)=>{
      const l=x*d,t=y*d
      if(!code)return rect('#fffbee',l,t,d,d)
      rect(palette[code],l,t,d,d)
      rect('#0007',l,t,d,d)
      circle(l+9,t+9,9.05,palette[code])
      const lamp=p.createLinearGradient(l+5,t,l+10,t+18)
      ;[[0,'#ffffff64'],[.27,'#ffffff0b'],[.7,'#00000004'],[1,'#00000066']].forEach(([a,b])=>lamp.addColorStop(a,b))
      circle(l+9,t+9,9,lamp)
      circle(l+9,t+9.6,3.9,'#ffffff36')
      circle(l+9,t+9,3.7,'#140f1395')
      circle(l+9,t+8.2,3,'#0e18234a')
    }))
    cover=canvas.toDataURL('image/webp',.91).split(',')[1]
  }
  // For custom sheets the legend has its own minimum width, independent of the grid.
  const d=sheet?(Math.max(w,h)>130?(portable?25:34):Math.max(w,h)>72?40:50):50
  const span=sheet?(listOnly?(colors>130?4522:2600):Math.max(2600,w*d)):w*d
  const left=134+(span-w*d)/2,top=270,baseY=listOnly?320:top+h*d+158
  const cols=sheet?Math.floor(span/646):w>68?5:4
  canvas.width=268+span;canvas.height=baseY+Math.ceil(colors/cols)*110+202
  const W=canvas.width,H=canvas.height
  rect('#f9f6ed',0,0,W,H)
  // Misty outer scroll, clear construction grid.
  const sky=p.createLinearGradient(0,0,W,0)
  sky.addColorStop(0,'#e0eae2');sky.addColorStop(.62,'#f5e5ce');sky.addColorStop(1,'#f4e7cf')
  rect(sky,0,0,W,175)
  circle(W*.68,92,58,'#fff7d7')
  for(let k=0;k<3;k++){
    p.fillStyle=['#b6c4b885','#819a9080','#57787391'][k]
    p.beginPath();p.moveTo(W*.4,175)
    for(let i=0;i<=130;i++){
      const a=i/130
      p.lineTo((.4+.43*a)*W,175-Math.sin(a*Math.PI)*(90-24*k+16*Math.sin(i*.16+k)+7*Math.cos(i*.55)))
    }
    p.lineTo(W*.83,175);p.closePath();p.fill()
  }
  const face=direction==='normal'?'正向':'镜像'
  if(sheet){
    p.font='700 74px SimSun,serif';p.fillStyle='#213e3a';p.textBaseline='middle'
    p.fillText(name,134,90,1240)
    label(listOnly?'色号清单':face+'  /  色号总图',1440,92,46,{color:'#963e2c'})
    label(w+' × '+h+' 格     '+beads+' 颗',1920,92,39)
  }else{
    label(name,left,90,90,{type:'STSong,SimSun,serif',weight:700})
    label(face+'  /  色号总图',left+442,92,46,{color:'#963e2c'})
    label(w+' × '+h+' 格     '+beads+' 颗',left+930,92,39)
  }
  p.drawImage(mark,W-386,18,314,140)
  if(!listOnly){
  rect('#ffffff',left-62,top-63,w*d+124,h*d+126)
  rows.forEach((row,y)=>row.forEach((code,x)=>{
    const l=left+x*d,t=top+y*d
    if(!code)return
    const c=palette[code]
    rect(c,l,t,d,d)
    const px=sheet?Math.floor((code.length===2?.52:.41)*d):code.length===2?25:21
    label(code,l+d/2,t+d/2+1,px,{type:'Arial,sans-serif',align:'center',color:contrast(c),weight:700,width:d-4})
  }))
  for(const horizontal of [true,false]){
    const len=horizontal?h:w
    for(let i=0;i<=len;i++){
      const heavy=i%26===0||i===len
      const line=(color,b)=>horizontal?rect(color,left,top+i*d-b/2,w*d,b):rect(color,left+i*d-b/2,top,b,h*d)
      if(heavy)line('#fff',6)
      line(heavy?'#1c3235':i%5===0?'#0b15288c':'#15242f47',heavy?3:i%5===0?2:1)
      if(i>=len)continue
      const opt={align:'center',type:'Arial',weight:700,color:(i+1)%5===0?'#b13723':'#1d3437'}
      if(horizontal)for(const x of [left-33,W-left+33])label(String(i+1),x,top+(i+.5)*d,sheet?Math.floor(d*.49):27,opt)
      else for(const y of [top-32,top+h*d+32])label(String(i+1),left+(i+.5)*d,y,sheet?Math.floor(d*.49):27,opt)
    }
  }
  }
  label('用色清单  /  '+colors+' 色',134,baseY-40,43,{weight:700})
  label((listOnly?'用量':face)+'     '+w+' 列 × '+h+' 行',W-134,baseY-40,33,{align:'right'})
  const slot=span/cols
  legend.forEach(({hex,code,n},i)=>{
    const x=134+i%cols*slot,y=baseY+Math.floor(i/cols)*110
    rect('#d2d7cc',x,y,slot,2);rect(hex,x+2,y+16,77,77)
    p.strokeStyle='#36312a44';p.strokeRect(x+2,y+16,77,77)
    label(code,x+103,y+55,46,{weight:700})
    label(hex,x+230,y+55,34,{type:'Arial'})
    label(n+' 颗',x+slot-32,y+55,36,{align:'right'})
  })
  label('色号参考体系  MARD     /     HEX 仅供屏幕参考，品牌、批次及屏幕可能造成色差，请以实物为准。',134,H-121,35,{width:W-268})
  label(listOnly?'请按实际色号备料，空位不计入用量。':'按图中坐标摆放。镜像仅左右翻转图案，色号与坐标正向阅读。',134,H-59,33)
  if(asBlob){
    const blob=await new Promise(done=>canvas.toBlob(done,'image/png'))
    canvas.width=canvas.height=1
    if(!blob)throw Error('设备没有足够的绘图空间，请关闭其他页面再试')
    return {grid:{x:left,y:top,step:d},blob,width:W,height:H}
  }
  return {grid:{x:left,y:top,step:d},cover,png:canvas.toDataURL('image/png').split(',')[1],width:W,height:H}
}
