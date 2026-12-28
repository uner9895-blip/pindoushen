// The filter and the category rail operate the same native control.
export function exhibit(){
  const nav=document.querySelector('#seriesNav'),filter=document.querySelector('#filter')
  return {
    fill(feature,covers){
      nav.replaceChildren()
      for(const option of filter.options){
        const b=document.createElement('button')
        b.value=option.value
        b.textContent=option.value||'全部'
        b.addEventListener('click',()=>{
          filter.value=option.value
          filter.dispatchEvent(new Event('change'))
        })
        nav.append(b)
      }
      if(!feature)return
      const plate=document.querySelector('#firstPlate'),frame=document.querySelector('#beyond')
      frame.querySelector('h2').textContent=feature.name
      frame.querySelector('p').textContent=feature.size.replace('x',' × ')+' 格　/　'+feature.series
      document.querySelector('#workLens').href=feature.normal
      plate.alt=feature.name
      plate.onload=()=>{frame.hidden=false}
      plate.onerror=()=>{plate.onerror=null;plate.src=feature.thumb}
      plate.src=covers[feature.normal]||feature.thumb
    },
    sync(){
      for(const b of nav.children)b.setAttribute('aria-pressed',String(b.value===filter.value))
    }
  }
}
