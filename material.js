// Display-only detail, shared by the flight and the movable model. Unit 0
// always belongs to the original grid. Missing textures use neutral samples.
export function detailMap(gl,program,name,unit,file,redraw){
  const id=gl.createTexture(),target=gl.TEXTURE_2D,image=new Image()
  gl.uniform1i(gl.getUniformLocation(program,name),unit)
  function put(upload){
    const active=gl.getParameter(gl.ACTIVE_TEXTURE)
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.bindTexture(target,id)
    upload()
    gl.generateMipmap(target)
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.activeTexture(active)
  }
  put(()=>gl.texImage2D(target,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,255])))
  image.onload=()=>{
    if(gl.isContextLost())return
    const prior=gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
    try{put(()=>gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image))}
    finally{gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,prior)}
    redraw?.()
  }
  image.src=new URL(file,import.meta.url).href
  return ()=>{image.onload=null;gl.deleteTexture(id)}
}

// Red/green encode micro-normal variation, blue controls the specular lobe.
// Filter explicitly inside divergent ray paths. Keep detail fixed to the bead.
export const polymer=`
uniform sampler2D finishMap;
float surface(inout vec3 n,vec2 cell,vec2 local,float depth,float scale){
  if(scale<9.)return .5;
  vec3 grain=textureLod(finishMap,(cell+local+vec2(depth*.14,depth*.64))*.255,
                        max(0.,log2(132./scale))).rgb-vec3(.502);
  float mixIn=smoothstep(9.,68.,scale);
  vec3 micro=vec3(grain.xy,grain.x*.71-grain.y*.52);
  n=normalize(n+micro*(.161*mixIn));
  return clamp(.5+grain.b*mixIn*.84,.06,.94);
}
`
