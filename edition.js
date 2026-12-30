// The first group was cross-checked with independent originals. Shelf keys
// also include explicitly marked prints reconstructed from overview, larger
// sections and counts. Keep one location per label and verify every pixel.
const plates=[
  {direction:'normal',size:3859612,
    file:'9b71cb502e0df70863ba8c3652ec8224fe33fbaf6121ba515edbbba5b1adb5ba',
    grid:'11363756a3155dd9fbed6fd164e5412405fe9526814ba73b2ba86f1c6c1220d6'},
  {direction:'mirror',size:3865455,
    file:'61af453d4cfd32ded5996457dfa103955c219ff433ee8921911e1e94ef88ba6f',
    grid:'818b322256c5ed7397e66ea9d7ad529f7658ecffc6e3ca2bf5f1e373c6f8aaeb'}
]
const labels=[
  [0,'H16','#1B1213'],[13,'H6','#2C2C2C'],[62,'G8','#4B2B1C'],[65,'G17','#79544E'],
  [66,'P23','#A3656A'],[70,'M8','#AE8082'],[72,'H2','#FFFFFF'],[73,'E23','#937D8A'],
  [76,'H5','#464648'],[78,'H7','#010101'],[99,'C18','#213244'],[173,'M12','#644B51'],
  [175,'E22','#B58B9F'],[176,'P22','#DFAAA4'],[177,'H17','#F0EEEF'],[204,'P2','#ABABAB'],
  [205,'H22','#CACADA'],[407,'D19','#D8C2D9'],[595,'F20','#C69495'],[618,'E17','#F7E3EC'],
  [2133,'F21','#F2BBC6'],[2134,'E15','#F5C9CA'],[4016,'F14','#FCADB2'],[5395,'C28','#BDCEED'],
  [5396,'C21','#BEDDFC'],[5671,'F9','#E0677A'],[5775,'F6','#913635']
]
const region={cols:104,rows:104,x:208,y:574,width:2704,height:2704}
const editions=[
  {name:'驯雪',region,labels,plates,edge:3},
  {name:'一伞听雨',region:{"x":189,"y":620,"width":3744,"height":3744,"cols":104,"rows":104},
    labels:[[0,"H3","#B4B4B4"],[10,"H4","#878787"],[11,"H5","#464648"],[12,"H6","#2C2C2C"],[41,"H16","#1B1213"],[317,"M15","#747D7A"],[628,"H11","#CDCDCD"],[1190,"G8","#4B2B1C"],[1192,"F6","#913635"],[1770,"H20","#96A09F"],[2662,"G17","#79544E"],[2663,"G14","#8B684C"],[2767,"G21","#B38561"],[2768,"G16","#F2D8C1"],[2770,"M7","#B0A796"],[3476,"M8","#AE8082"],[3702,"M10","#C6B2BB"],[4063,"H23","#9B9C94"],[4168,"M9","#A88764"],[5036,"M12","#644B51"]],
    plates:[{"direction":"normal","size":1252228,"file":"8a320d5a4d20b0c7e65820159e7472e841b0585a3bb051029f68acdf30327252","grid":"66bab58797deabf93ec4259686ade05e36f4b4cb89c3697712b381fb7fe48147"},
      {"direction":"mirror","size":1258629,"file":"b47c57c49d6136436ebbae101af7061c97d4075b907494e9377ec3e7439bdc51","grid":"1404ff8c338ece60552c15158b909ae9bb9738af588aa1050777da9fc0eb6489"}]},
  {name:'失语',region:{"x":324,"y":800,"width":3952,"height":3952,"cols":104,"rows":104},
    labels:[[0,"H7","#010101"],[5,"H6","#2C2C2C"],[9,"H5","#464648"],[10,"H16","#1B1213"],[22,"H4","#878787"],[334,"H3","#B4B4B4"],[438,"H11","#CDCDCD"],[542,"H9","#EFEDEE"],[751,"H2","#FFFFFF"],[3599,"F7","#911932"]],
    plates:[{"direction":"normal","size":1481936,"file":"c3fcbb2c9f67480b348ba4cbc7ff514f5e60b2a53503a9431d757eae2e3248ef","grid":"7f11cb48f7cb8a020b1b4529cb28f57544f0159f4a30e0784f11d4046a6ac06e"},
      {"direction":"mirror","size":1484585,"file":"bd3bbaeea7fb74568b01d9e20d6db1000ca9476216ba14d98d9ead1852a38b1b","grid":"196517a7da17ee6d41ccaeea364fdfa22f3f08b25d15c59cbe030c49a4cd0537"}]},
  {name:'圣冕·男版',region:{"x":324,"y":800,"width":3952,"height":3952,"cols":104,"rows":104},
    labels:[[0,"H7","#010101"],[1,"G8","#4B2B1C"],[4,"H16","#1B1213"],[8,"G14","#8B684C"],[12,"G13","#B2714B"],[13,"A11","#FEDB99"],[14,"H13","#F4EFD1"],[16,"G16","#F2D8C1"],[17,"G4","#DCB387"],[18,"G5","#E7B34E"],[27,"G21","#B38561"],[28,"F10","#874628"],[77,"G17","#79544E"],[79,"H6","#2C2C2C"],[103,"F11","#6F321D"],[131,"G3","#F1C4A5"],[468,"G1","#FFE4D3"],[496,"M9","#A88764"],[758,"M7","#B0A796"],[966,"A23","#E1C9BD"],[1019,"H19","#F2EEE5"],[1045,"H12","#FDF6EE"],[1123,"E16","#FBF4EC"],[2653,"F20","#C69495"],[2702,"E11","#F7DAD4"],[4818,"H3","#B4B4B4"],[8106,"H2","#FFFFFF"]],
    plates:[{"direction":"normal","size":2262776,"file":"7364f0334d3fc1c9a82402fe9cf09d496de689dbfed2c490c0f8e92e7e234f29","grid":"614377f08226ae87f2293cfd45dcb204a4f7d3c823756097722801b332ad3699"},
      {"direction":"mirror","size":2264745,"file":"635b99e55709e300f7fe82224a7bc85d539e8f7882d3729049b415112fdcd79b","grid":"700582a0a546c761d193eaa8b0b6fc6dad83e4ceedbafd3b6fa16ad88a83dda6"}]},
  {name:'烟雨清绝',region:{"x":180,"y":430,"width":3536,"height":3536,"cols":104,"rows":104},
    labels:[[0,"H13","#F4EFD1"],[5,"M4","#E0D4BC"],[7,"G11","#DAC898"],[60,"M1","#BBC6B6"],[61,"H20","#96A09F"],[63,"H3","#B4B4B4"],[118,"G16","#F2D8C1"],[140,"G2","#FCC6AC"],[154,"H4","#878787"],[155,"G14","#8B684C"],[170,"H11","#CDCDCD"],[204,"T1","#FCFDFF"],[245,"M15","#747D7A"],[253,"F7","#911932"],[258,"H12","#FDF6EE"],[260,"M9","#A88764"],[369,"F19","#BE454A"],[371,"G4","#DCB387"],[421,"G8","#4B2B1C"],[431,"H5","#464648"],[458,"F6","#913635"],[538,"H16","#1B1213"],[541,"H6","#2C2C2C"],[678,"E14","#FAD4BF"],[682,"G21","#B38561"],[805,"H14","#CED7D4"],[2989,"B20","#CAEDCF"],[3223,"M3","#697E80"],[4760,"H2","#FFFFFF"],[5872,"F23","#EC806D"],[7922,"G5","#E7B34E"],[7966,"B10","#9AD1BA"]],
    plates:[{"direction":"normal","size":1439623,"file":"6f6361ed2d1f9ea244c42e2f3ada8ac7d78767c1cd89fbecc115a5eda0c9fdfa","grid":"b3fe97797aa7567a06312dbd7120a714634546d3c2ab42f0b57ab3a44cd98cdc"},
      {"direction":"mirror","size":1443149,"file":"ae727dbac797f51bdc6e2847f5d00b5cdfa455745b661fc11d6472dbd5cbcad4","grid":"e19478bd60942db8604eab82aff2351ce9ac9d32ad4a995bcc86eeea1d5a4341"}]}
]
async function digest(data){
  const value=await crypto.subtle.digest('SHA-256',data)
  return Array.from(new Uint8Array(value),b=>b.toString(16).padStart(2,'0')).join('')
}
// Additional shelf editions use positions measured in each printed direction.
// Cache the local index, not any uploaded picture or reconstructed matrix.
let keyRequest
async function printedEditions(){
  keyRequest??=fetch(new URL('./plate-keys.json?shelf3',import.meta.url))
    .then(r=>{if(!r.ok)throw Error();return r.json()})
    .then(keys=>keys.map(({name,x,y,cols,rows,pitch,edge,labels,legacy,...entry})=>({
      name,labels,edge,legacy,oriented:true,plates:[entry],
      region:{x,y,cols,rows,width:cols*pitch,height:rows*pitch}
    }))).catch(()=>{keyRequest=null;return []})
  return keyRequest
}
// Lossless PNG encoders can change metadata and compression. Check ALL
// decoded pixels, including every margin, before trying the original labels.
// Bounded canvas memory: for 3500px-wide sheets a stripe is under 2 MiB.
async function rasterHash(bitmap){
  const canvas=document.createElement('canvas')
  canvas.width=bitmap.width;canvas.height=128
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const parts=[]
  for(let y=0;y<bitmap.height;y+=canvas.height){
    const h=Math.min(canvas.height,bitmap.height-y)
    ctx.clearRect(0,0,canvas.width,h)
    ctx.drawImage(bitmap,0,y,canvas.width,h,0,0,canvas.width,h)
    parts.push(await digest(ctx.getImageData(0,0,canvas.width,h).data))
  }
  return digest(new TextEncoder().encode(parts.join('')))
}
export async function verifiedPlate(file,bitmap,palette){
  if(!crypto.subtle)return
  const all=editions.concat(await printedEditions())
  const candidates=all.filter(d=>d.plates.some(p=>p.size===file.size))
  let edition,entry
  if(candidates.length){
    const hash=await digest(await file.arrayBuffer())
    edition=candidates.find(d=>d.plates.some(p=>p.file===hash))
    entry=edition?.plates.find(p=>p.file===hash)
  }
  if(!entry&&file.type==='image/png'){
    const sameSize=all.filter(d=>d.plates.some(p=>p.raster?.[0]===bitmap.width&&p.raster[1]===bitmap.height))
    if(sameSize.length){
      const hash=await rasterHash(bitmap)
      const match=p=>p.raster?.[0]===bitmap.width&&p.raster[1]===bitmap.height&&p.raster[2]===hash
      edition=sameSize.find(d=>d.plates.some(match))
      entry=edition?.plates.find(match)
    }
  }
  if(!entry)return
  const {name,labels,region,edge=4,legacy=[]}=edition
  if(labels.some(([,code,hex])=>code!==null&&!palette.some(c=>c.code===code&&c.previewHEX.toUpperCase()===hex&&c.paletteId==='PDS'&&c.version==='1.0')))return
  const {cols,rows,x,y,width,height}=region,pitch=width/cols,side=pitch-2*edge
  if(x+width>bitmap.width||y+height>bitmap.height||!Number.isInteger(pitch)||pitch!==height/rows)return
  const flip=entry.direction==='mirror'
  // Sample a row at a time. Compare the full interior (ink AND background)
  // against the representative label. Ignore the outer ruling.
  const strip=document.createElement('canvas')
  strip.width=width;strip.height=side
  const g=strip.getContext('2d',{willReadFrequently:true})
  const refs=[]
  for(const [pos,code] of labels){
    const col=flip&&!edition.oriented?cols-1-pos%cols:pos%cols
    g.drawImage(bitmap,x+col*pitch+edge,y+Math.floor(pos/cols)*pitch+edge,side,side,0,0,side,side)
    refs.push([code,new Uint32Array(g.getImageData(0,0,side,side).data.buffer)])
  }
  function same(a,start,b){
    for(let j=0;j<side;j++)for(let i=0;i<side;i++)if(a[start+j*width+i]!==b[j*side+i])return false
    return true
  }
  const matrix=[]
  for(let r=0;r<rows;r++){
    g.drawImage(bitmap,x,y+r*pitch+edge,width,side,0,0,width,side)
    const pixels=new Uint32Array(g.getImageData(0,0,width,side).data.buffer),line=[]
    for(let c=0;c<cols;c++){
      const label=refs.find(([,ref])=>same(pixels,c*pitch+edge,ref))
      if(!label)return
      line.push(label[0])
    }
    matrix.push(line)
  }
  if(await digest(new TextEncoder().encode(JSON.stringify(matrix)))!==entry.grid)return
  return {name:name+' · '+(flip?'镜像':'正向'),direction:entry.direction,region:{...region},rows:matrix,legacy,reconstructed:entry.reconstructed===true}
}
