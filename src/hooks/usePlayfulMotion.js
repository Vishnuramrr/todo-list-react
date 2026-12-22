import { useEffect } from 'react'

// Cosmetic feedback only: never intercept clicks or update application data.
export function usePlayfulMotion(){
  useEffect(()=>{
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
    const animations=new Set(),buttons=new WeakMap(),bursts=new Map()
    const removeBurst=element=>{clearTimeout(bursts.get(element));bursts.delete(element);element.remove()}
    const clear=()=>{for(const animation of animations)animation.cancel();animations.clear();for(const element of bursts.keys())removeBurst(element)}
    const click=event=>{
      if(reduced.matches||!(event.target instanceof Element))return
      const control=event.target.closest('button,summary,input[type="checkbox"],input[type="radio"]')
      if(!control?.closest('.app')||control.matches(':disabled,[aria-disabled="true"]'))return
      try{
        buttons.get(control)?.cancel()
        const animation=control.animate([{scale:'1'},{scale:'.94',offset:.25},{scale:'1.025',offset:.65},{scale:'1'}],{duration:260,easing:'ease-out'})
        buttons.set(control,animation);animations.add(animation)
        const done=()=>animations.delete(animation)
        animation.finished.then(done,done)
        if(control.matches('.ms-danger'))return
        const bounds=control.getBoundingClientRect(),dialog=control.closest('dialog[open]')
        const x=event.detail?event.clientX:bounds.left+bounds.width/2,y=event.detail?event.clientY:bounds.top+bounds.height/2
        const layer=document.createElement('span'),host=document.createElement('span')
        layer.className='ms-click-layer';layer.setAttribute('aria-hidden','true');layer.inert=true
        host.className='ms-click-burst';host.setAttribute('aria-hidden','true');host.inert=true
        host.style.color=getComputedStyle(control).getPropertyValue('--accent')||'#7661d8'
        if(dialog){const box=dialog.getBoundingClientRect();layer.style.position='absolute';host.style.left=`${x-box.left+dialog.scrollLeft-dialog.clientLeft}px`;host.style.top=`${y-box.top+dialog.scrollTop-dialog.clientTop}px`}
        else{host.style.left=`${x}px`;host.style.top=`${y}px`}
        for(const [dx,dy]of [[-22,-20],[22,-20],[-18,15],[18,15]]){
          const star=document.createElement('span');star.textContent='✦';star.style.setProperty('--spark-x',`${dx}px`);star.style.setProperty('--spark-y',`${dy}px`);host.append(star)
        }
        layer.append(host);(dialog||document.body).append(layer)
        bursts.set(layer,setTimeout(()=>removeBurst(layer),550))
        if(bursts.size>4)removeBurst(bursts.keys().next().value)
      }catch{/* Unsupported or interrupted visual effects must not affect the action. */}
    }
    document.addEventListener('click',click,{capture:true,passive:true})
    reduced.addEventListener('change',clear)
    return()=>{document.removeEventListener('click',click,true);reduced.removeEventListener('change',clear);clear()}
  },[])
}
