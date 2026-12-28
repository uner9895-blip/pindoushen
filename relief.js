import {detailMap,polymer} from './material.js'
// An orthographic ray crosses a few grid cells, regardless of the full matrix size.
// One texture texel per bead. The hole, top, rounded lip and inner and outer walls
// are intersected in 3D. A transparent texel is an actual empty position.
const vertex=`#version 300 es
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(p*2.-1.,0.,1.);
}`
const fragment=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D art;
uniform sampler2D paperMap;
${polymer}
uniform vec2 screen,origin,board,orientation;
uniform float bead,tilt,night;
uniform int finish;
out vec4 color;

vec4 sampleCell(vec2 p){
  if(p.x<0.||p.y<0.||p.x>=board.x||p.y>=board.y)return vec4(0.);
  return texelFetch(art,ivec2(p),0);
}
const float radius=.481,bore=.204,h=.87;
vec3 shade(vec2 pix){
  vec2 uv=vec2(pix.x-screen.x*.5,screen.y*.5-pix.y)/bead;
  vec2 across=orientation,away=vec2(-across.y,across.x);
  float sn=sin(tilt),cs=cos(tilt);
  vec2 dir=-away*sn/cs;
  vec2 base=origin+uv.x*across+uv.y/cs*away;
  vec2 top=base-.5*h*dir;
  vec2 floorP=base+.5*h*dir;
  vec2 light=-.37*across-.52*away;
  vec3 table=mix(vec3(.90,.882,.834),vec3(.085,.158,.165),night);
  vec2 sheet=floorP*vec2(1./20.,1./11.72);
  float fiber=finish==0?0.:textureLod(paperMap,sheet,max(0.,log2(25.6/bead))).r-.502;
  table*=1.036-.16*dot(uv*bead/screen,uv*bead/screen)+fiber*.44;
  vec2 shadow=floorP+light*.56;
  float contact=sampleCell(floorP).a*(1.-smoothstep(.43,.64,length(fract(floorP)-.5)));
  float soft=sampleCell(shadow).a*(1.-smoothstep(.27,.66,length(fract(shadow)-.5)));
  table*=1.-.27*contact-.28*soft;
  vec2 grid=floor(top);
  vec2 stepCell=sign(dir);
  vec2 unit=1./max(abs(dir),vec2(.00001));
  vec2 crossing=mix(fract(top),1.-fract(top),step(vec2(0.),dir))*unit;
  float aa=max(.0000001,dot(dir,dir));
  vec3 viewDir=normalize(vec3(-dir,1.));
  vec3 key=normalize(vec3(light,.84));
  for(int j=0;j<7;j++){
    vec4 rgb=sampleCell(grid);
    if(rgb.a>.5){
      vec2 p=top-grid-.5;
      float b=dot(p,dir),r2=dot(p,p),z=-1.;
      bool inside=r2<bore*bore;
      bool wall=inside||r2>radius*radius;
      if(!wall)z=0.;
      else if(aa>.000001){
        float r=inside?bore:radius;
        float det=b*b-aa*(r2-r*r);
        if(det>=0.)z=(-b+(inside?1.:-1.)*sqrt(det))/aa;
      }
      if(z>=0.&&z<h){
        vec2 v=p+z*dir;
        float r=length(v);
        vec2 radial=normalize(v);
        vec3 side=vec3(radial,0.)*(r<(radius+bore)*.5?-1.:1.);
        float rim=min(abs(radius-r),abs(r-bore));
        float edge=1.-smoothstep(0.,.066,rim);
        float bend=wall?.58+.42*smoothstep(0.,.048,z):.56*edge;
        vec3 normal=normalize(mix(vec3(0.,0.,1.),side,bend));
        // A slight variation in the cut plane catches the same softbox at
        // different angles. Keep the grid, outside edge and bore unchanged.
        vec2 slope=fract(grid*mat2(.75488,.56984,.37331,.81917))-.5;
        normal=normalize(normal+vec3(slope*.061*(1.-bend),0.));
        float rough=finish==0?.5:surface(normal,grid,v,z,bead);
        float diff=max(0.,dot(normal,key));
        vec3 ray=reflect(-viewDir,normal);
        float facing=clamp(dot(normal,viewDir),0.,1.);
        float fresnel=pow(1.-facing,3.);
        float spec=pow(max(0.,dot(normal,normalize(viewDir+key))),mix(88.,25.,rough));
        vec2 env=vec2(dot(ray.xy,across),dot(ray.xy,away));
        float window=exp(-abs(env.y+.42)*mix(34.,9.,rough))*(1.-smoothstep(.24,.76,abs(env.x+.26)));
        float strip=exp(-abs(env.x-.68)*19.)*(1.-smoothstep(.38,.92,abs(env.y)));
        float lift=clamp(z/h,0.,1.);
        float ambient=inside?(.54-.39*lift):1.-.42*lift;
        float between=sampleCell(grid+.5+radial*.61).a;
        if(wall&&!inside)ambient*=1.-between*.48*smoothstep(.015,.39,z);
        // Sky reflected in the recess, warm key opposite a slim cool strip.
        vec3 body=(rgb.rgb*(.62+.39*diff)+vec3(.017,.013,.011))*ambient;
        body+=vec3(.021,.038,.052)*(1.-diff)*ambient;
        body+=vec3(1.,.94,.83)*(.29*spec+.24*window)*(1.13-.38*rough)*ambient;
        body+=vec3(.72,.86,1.)*(.4*strip+.21*fresnel+.024*edge)*ambient;
        body+=rgb.rgb*.085*edge*(1.-lift)*smoothstep(.35,1.,diff);
        body-=.047*body*body*body;
        if(bead<5.)body=mix(rgb.rgb*.89+.04,body,smoothstep(1.5,5.,bead));
        return body;
      }
    }
    if(min(crossing.x,crossing.y)>h)break;
    if(crossing.x<crossing.y){grid.x+=stepCell.x;crossing.x+=unit.x;}
    else{grid.y+=stepCell.y;crossing.y+=unit.y;}
  }
  return table;
}
void main(){
  vec2 p=gl_FragCoord.xy;
  vec3 v;
  if(finish==0)v=shade(p);
  else v=(shade(p+vec2(-.375,-.125))+shade(p+vec2(.125,-.375))+
          shade(p+vec2(.375,.125))+shade(p+vec2(-.125,.375)))*.25;
  color=vec4(v,1.);
}`

export function previewLens(canvas,redraw){return render(canvas,null,[],redraw)}
function render(canvas,rows,palette,redraw){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:true})
  if(!gl)throw Error('此浏览器的立体加速不可用。你仍可正常制图和导出。')
  function compile(type,source){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,source);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  const program=gl.createProgram()
  compile(gl.VERTEX_SHADER,vertex);compile(gl.FRAGMENT_SHADER,fragment)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const texture=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,texture)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  const where=id=>gl.getUniformLocation(program,id)
  function upload(w,h,rgba){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
    gl.uniform1i(where('art'),0);gl.uniform2f(where('board'),w,h)
  }
  if(rows){
    const W=rows[0].length,H=rows.length
    const colors=new Map(palette.map(c=>[c.code,parseInt(c.previewHEX.slice(1),16)]))
    const pixels=new Uint8Array(W*H*4)
    let k=0
    for(const row of rows)for(const id of row){
      const rgb=colors.get(id)
      pixels[k++]=rgb>>>16;pixels[k++]=(rgb>>>8)&255;pixels[k++]=rgb&255;pixels[k++]=id===null?0:255
    }
    upload(W,H,pixels)
  }
  const glaze=detailMap(gl,program,'finishMap',1,'bead-light.webp',redraw)
  const paper=detailMap(gl,program,'paperMap',2,'paper-light.webp',redraw)
  return {upload,
    draw({angle,tilt,x,y,bead,night},fine){
      const w=canvas.clientWidth,h=canvas.clientHeight
      const s=Math.min(devicePixelRatio||1,Math.sqrt((fine?1600000:540000)/(w*h)),fine?2:1)
      const dw=Math.round(w*s),dh=Math.round(h*s)
      if(!dw||!dh)return
      if(canvas.width!==dw||canvas.height!==dh){canvas.width=dw;canvas.height=dh}
      gl.viewport(0,0,dw,dh)
      gl.uniform2f(where('screen'),dw,dh);gl.uniform2f(where('origin'),x,y)
      gl.uniform2f(where('orientation'),Math.cos(angle),Math.sin(angle))
      gl.uniform1f(where('tilt'),tilt);gl.uniform1f(where('bead'),bead*s)
      gl.uniform1f(where('night'),night?1:0);gl.uniform1i(where('finish'),fine?1:0)
      gl.drawArrays(gl.TRIANGLES,0,3)
    },
    close(){glaze();paper();gl.deleteTexture(texture);gl.deleteProgram(program);canvas.width=canvas.height=1}
  }
}

// Focus the detail view on a region with edges, even when the centre is unoccupied.
function detailPoint(rows){
  const h=rows.length,w=rows[0].length
  const step=Math.max(1,Math.min(12,Math.floor(Math.min(w,h)/7)))
  let best=-1,x=w/2,y=h/2
  for(let top=0;top<h;top+=step)for(let left=0;left<w;left+=step){
    let edges=0,density=0
    for(let j=top;j<Math.min(h,top+step);j++)for(let i=left;i<Math.min(w,left+step);i++){
      const code=rows[j][i]
      if(code!==null){
        density++
        if(j&&rows[j-1][i]!==code)edges++
        if(i&&rows[j][i-1]!==code)edges++
      }
    }
    if(!density)continue
    const cx=Math.min(w-.5,left+step/2),cy=Math.min(h-.5,top+step/2)
    const score=edges+.15*density-.01*(Math.abs(w/2-cx)+Math.abs(h/2-cy))
    if(score>best){best=score;x=cx;y=cy}
  }
  return {x,y}
}

export function relief({desk,read,inform}){
  const modal=document.createElement('dialog')
  modal.className='studioLab';modal.id='relief'
  modal.setAttribute('aria-label','立体成品预览')
  modal.innerHTML=`<header><strong>立体成品</strong><span id="glTitle"></span><button id="glClose">返回制图</button></header>
    <canvas aria-label="立体拼豆，拖动旋转，滚轮缩放"></canvas>
    <div class="labBar"><button id="glFit">全图</button><button id="glNear">看细节</button>
    <button id="glPan" aria-pressed="false">平移</button><button id="glTone">换底色</button>
    <button id="glLess" aria-label="缩小">−</button><button id="glMore" aria-label="放大">＋</button>
    <label>倾角<input id="glPitch" min="0" max="65" value="32" type="range"></label></div>
    <small>拖动旋转 · 滚轮或双指缩放 · 按住 Shift 平移。孔径、光影和材质为模拟效果，色号按原图保留。</small>`
  desk.append(modal)
  const q=id=>modal.querySelector('#gl'+id),canvas=modal.querySelector('canvas')
  let w,h,state,target,engine,frame,timer,pan
  const points=new Map(),rad=Math.PI/180,limit=(n,a,b)=>Math.min(b,Math.max(a,n))
  function paint(){
    if(!engine||!modal.open)return
    q('Pitch').value=Math.round(state.tilt/rad)
    clearTimeout(timer)
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=null
      if(!engine)return
      engine.draw(state,false)
      timer=setTimeout(()=>engine?.draw(state,true),135)
    })
  }
  function distance(){return .84*Math.min(canvas.clientWidth/(w+.2*h),canvas.clientHeight/(h+.2*w)/.84)}
  function fit(){
    Object.assign(state,{angle:-.135,tilt:32*rad,x:w/2,y:h/2,bead:Math.min(120,distance())})
    paint()
  }
  function translate(dx,dy){
    const co=Math.cos(state.angle),si=Math.sin(state.angle)
    dy/=Math.cos(state.tilt)
    state.x=limit(state.x+dx*co-dy*si,0,w)
    state.y=limit(state.y+dx*si+dy*co,0,h)
  }
  function zoom(factor,x=0,y=0){
    const old=state.bead
    state.bead=limit(old*factor,Math.min(120,distance()*.6),140)
    translate(x*(1/old-1/state.bead),y*(1/old-1/state.bead));paint()
  }
  canvas.onwheel=e=>{
    e.preventDefault()
    const r=canvas.getBoundingClientRect()
    zoom(Math.exp(limit(-e.deltaY/470,-.6,.6)),e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY])
  }
  canvas.onlostpointercapture=e=>points.delete(e.pointerId)
  canvas.onpointermove=e=>{
    const prev=points.get(e.pointerId)
    if(!prev||!engine)return
    const a=e.clientX,b=e.clientY,dx=a-prev[0],dy=b-prev[1]
    if(points.size===2){
      const other=[...points.values()].find(pt=>pt!==prev)
      const span=(x,y)=>Math.max(5,Math.hypot(x-other[0],y-other[1]))
      zoom(span(a,b)/span(...prev));translate(-dx/(2*state.bead),-dy/(2*state.bead))
    }else if(pan||e.shiftKey||e.buttons===4)translate(-dx/state.bead,-dy/state.bead)
    else{
      state.angle-=dx*.008
      state.tilt=limit(state.tilt+dy*.006,0,65*rad)
    }
    points.set(e.pointerId,[a,b]);paint()
  }
  q('Pan').onclick=()=>{pan=!pan;q('Pan').setAttribute('aria-pressed',String(pan))}
  q('Tone').onclick=()=>{state.night=!state.night;paint()}
  q('Pitch').oninput=e=>{state.tilt=Number(e.target.value)*rad;paint()}
  q('Fit').onclick=fit
  q('Near').onclick=()=>{Object.assign(state,target);state.bead=Math.max(state.bead,30);paint()}
  q('More').onclick=()=>zoom(1.5)
  q('Less').onclick=()=>zoom(1/1.5)
  q('Close').onclick=()=>modal.close()
  const observer=new ResizeObserver(()=>paint())
  modal.onclose=()=>{
    clearTimeout(timer);cancelAnimationFrame(frame);frame=null;points.clear()
    observer.disconnect();engine?.close();engine=null
  }
  return ()=>{
    const scene=read()
    if(!scene)return
    if(!scene.rows.some(r=>r.some(Boolean)))return inform('先画几颗豆，再预览立体效果。')
    h=scene.rows.length;w=scene.rows[0].length;target=detailPoint(scene.rows)
    q('Title').textContent=scene.name+' · '+w+' × '+h
    try{
      engine=render(canvas,scene.rows,scene.palette,paint)
      state={night:false};pan=false;q('Pan').setAttribute('aria-pressed','false')
      modal.showModal();observer.observe(canvas);fit()
    }catch(e){inform(e.message)}
  }
}
