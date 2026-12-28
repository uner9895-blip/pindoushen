import {detailMap,polymer} from './material.js'
// The camera travels over an annular cylinder lattice. Only a colour per
// bead is uploaded. No mesh/material per cell, no third party model or CDN.
const vertex=`#version 300 es
void main(){
  vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(v*2.-1.,0.,1.);
}`
const fragment=`#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D sheet;
${polymer}
uniform vec2 grid,res,target,pan;
uniform float stage;
uniform vec3 glint;
out vec4 outColor;
float sat(float f){return clamp(f,0.,1.);}
float ramp(float a,float b){return smoothstep(a,b,stage);}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
mat2 turn(float r){float c=cos(r),s=sin(r);return mat2(c,s,-s,c);}
vec3 spin(vec3 p,vec3 rot){
  p.yz=turn(rot.x)*p.yz;
  p.xz=turn(rot.y)*p.xz;
  p.xy=turn(rot.z)*p.xy;
  return p;
}
vec3 grain(vec2 a){return texelFetch(sheet,ivec2(clamp(a,vec2(0.),grid-1.)),0).rgb;}
const float hole=.209;
const float edge=.487;
const float depth=.804;
// Ray enters the top at a, descending by one unit for each slope step.
// Solve intersection with the inner or outer wall before the next slab.
float cylinder(vec2 a,vec2 slope,float rad,float side){
  float b=dot(slope,a),k=max(dot(slope,slope),.00000001);
  float d=b*b-k*(dot(a,a)-rad*rad);
  if(d<0.)return 9.;
  float t=(-b+side*sqrt(d))/k;
  return t>=0.?t:9.;
}
void main(){
 vec2 uv=vec2(gl_FragCoord.x/res.x,1.-gl_FragCoord.y/res.y);
 float sweep=ramp(0.,.29);
 float fly=ramp(.22,.64);
 float dive=ramp(.57,.91);
 float tilt=ramp(.20,.49)*(1.-ramp(.54,.795));
 float distanceScale=exp(3.32*fly+log(max(grid.x,grid.y)*.28)*dive);
 vec2 principal=mix(target/grid,vec2(.5),ramp(.19,.56));
 float focal=max(grid.x,grid.y)*1.23;
 vec3 angles=vec3(-.46*tilt+pan.y*.09*tilt,.22*tilt+pan.x*.11*tilt,.38*tilt);
 vec3 eye=vec3(target,-depth*ramp(.735,.917))+spin(vec3(0.,0.,focal/distanceScale),angles);
 vec3 ray=spin(vec3((uv-principal)*grid,-focal),angles);
 vec2 slope=ray.xy/-ray.z;
 // When we pass the front rim, start at the camera inside the bore.
 float entry=min(0.,eye.z);
 vec2 top=eye.xy+slope*(eye.z-entry);
 vec2 key=floor(top);
 float rnd=hash(key);
 vec2 pos=(key+.5)/grid;
 float phase=(1.-pos.x)*.67+pos.y*.16+.06*sin(8.*pos.y+pos.x*3.)+.07*rnd;
 float rise=smoothstep(phase-.025,phase+.073,sweep*1.34-.16);
 if(glint.z>0.){
   vec2 p=(pos-glint.xy)*grid;
   float d=length(p*vec2(.88,1.12));
   rise=max(rise,glint.z*(1.-smoothstep(3.,13.,d+3.2*rnd))*.91);
 }
 if(rise<=0.){outColor=vec4(0.);return;}
 vec2 local=top-key-.5;
 float radius=length(local);
 vec3 n=vec3(0.,0.,1.);
 float t=0.,occlusion=1.;
 float detail=ramp(.22,.55);
 float bevel=.043;
 vec3 color=grain(key);
 float inset=min(radius-hole,edge-radius);
 if(inset>=0.){
   float f=1.-smoothstep(.0,bevel,inset);
   vec2 dir=local/max(.0001,radius)*(radius<.34?-1.:1.);
   n=normalize(vec3(dir*f,.97-.69*f));
   occlusion=.94+.055*smoothstep(.0,.09,inset);
 }else if(radius<hole){
   t=cylinder(local,slope,hole,1.)-entry;
   if(t>=depth){
     float alpha=1.-ramp(.655,.77);
     outColor=vec4(.018,.033,.052,alpha*rise);return;
   }
   n=vec3(-normalize(local+slope*t),0.);
   occlusion=(.88-.48*smoothstep(0.,.6,t))*(.8-.27*sat(t*1.8));
 }else{
   t=cylinder(local,slope,edge,-1.);
   // A tilted ray can hit the next cell before it leaves the board.
   if(t>=depth){
     vec2 stepKey=floor(top+slope*depth)-key;
     vec2 alt=vec2(stepKey.x,0.);
     float tx=cylinder(local-alt,slope,edge,-1.);
     vec2 other=vec2(0.,stepKey.y);
     float ty=cylinder(local-other,slope,edge,-1.);
     float tz=cylinder(local-stepKey,slope,edge,-1.);
     if(ty<tx){tx=ty;alt=other;}
     if(tz<tx){tx=tz;alt=stepKey;}
     local-=alt;key+=alt;t=tx;color=grain(key);
   }
   if(t>=depth||min(key.x,key.y)<0.||any(greaterThanEqual(key,grid))){
     outColor=vec4(.022,.04,.055,rise);return;
   }
   n=vec3(normalize(local+slope*t),0.);
   occlusion=.83-.39*sat(t*2.);
 }
 float finishDetail=surface(n,key,local+slope*t,t,res.x*distanceScale/grid.x);
 vec3 v=normalize(-ray);
 vec3 sun=normalize(vec3(.54+pan.x*.58,-.73+pan.y*.2,.92));
 vec3 halfDir=normalize(sun+v);
 vec3 sky=normalize(vec3(-.7,-.48,.52));
 float diffuse=max(0.,dot(n,sun)),cool=max(0.,dot(n,sky));
 float sheen=pow(max(dot(n,halfDir),0.),mix(105.,31.,finishDetail));
 float fresnel=pow(1.-max(0.,dot(n,v)),3.);
 vec3 reflection=reflect(-v,n);
 float strip=exp(-abs(reflection.y+.42)*mix(36.,16.,finishDetail))*smoothstep(-.72,.12,reflection.x);
 float rimLight=smoothstep(.47,.99,dot(n,sky));
 vec3 lum=color*(.51+.64*diffuse+.16*cool)*occlusion;
 lum+=(vec3(1.,.86,.62)*(.8*sheen+.23*strip)+vec3(.66,.82,1.)*(.15*rimLight+.09*fresnel))*(.43+.64*detail)*occlusion;
 lum*=.982+.036*rnd;
 lum+=vec3(1.,.72,.34)*.19*(1.-rise);
 lum*=1.-.31*smoothstep(.27,.87,length(uv-.5));
 outColor=vec4(lum,rise);
}`

export function flight(canvas){
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,powerPreference:'low-power'})
  if(!gl)return null
  const code=gl.createProgram()
  function compile(kind,s){
    const shader=gl.createShader(kind)
    gl.shaderSource(shader,s);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(code,shader);gl.deleteShader(shader)
  }
  compile(gl.VERTEX_SHADER,vertex);compile(gl.FRAGMENT_SHADER,fragment)
  gl.linkProgram(code)
  if(!gl.getProgramParameter(code,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(code))
  gl.useProgram(code)
  const loc=name=>gl.getUniformLocation(code,name)
  const un=Object.fromEntries(['grid','stage','target','pan','res','glint'].map(k=>[k,loc(k)]))
  detailMap(gl,code,'finishMap',1,'bead-light.webp')
  const tex=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,tex)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  let pixelBudget=1840000
  return {
    set(frame,cx,cy){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,frame.width,frame.height,0,gl.RGBA,gl.UNSIGNED_BYTE,frame.data)
      gl.uniform2f(un.grid,frame.width,frame.height)
      gl.uniform2f(un.target,cx+.5,cy+.5)
    },
    draw(t,mx,my,moving,fx,fy,light){
      const w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      const scale=Math.min(moving?.89:1.45,devicePixelRatio,Math.sqrt((moving?pixelBudget*.65:pixelBudget)/(w*h)))
      const x=Math.round(w*scale),y=Math.round(h*scale)
      if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y;gl.viewport(0,0,x,y)}
      gl.uniform2f(un.res,x,y);gl.uniform2f(un.pan,mx,my)
      gl.uniform3f(un.glint,fx,fy,light)
      gl.uniform1f(un.stage,t)
      gl.drawArrays(gl.TRIANGLES,0,3)
    },
    soften(){pixelBudget=720000}
  }
}
