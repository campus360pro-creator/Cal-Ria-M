import {useCallback,useRef} from 'react'

/**
 * Sizes a panel to end exactly at the bottom of the screen, whatever sits above it
 * (a toolbar that wraps onto two rows, a warning, browser zoom). Small screens keep the CSS height.
 */
export function useFitHeight(){
 const stop=useRef<()=>void>(()=>{})
 return useCallback((el:HTMLDivElement|null)=>{
  stop.current()
  if(!el)return
  const scroller=el.closest('main')
  const fit=()=>{
   if(!window.matchMedia('(min-width:761px)').matches){el.style.removeProperty('block-size');return}
   const top=el.getBoundingClientRect().top+(scroller?.scrollTop??0)+window.scrollY
   const below=scroller?parseFloat(getComputedStyle(scroller).paddingBottom)||0:0
   const size=`max(22rem, ${Math.floor(window.innerHeight-top-Math.max(below,12))}px)`
   if(el.style.blockSize!==size)el.style.blockSize=size
  }
  const watch=new ResizeObserver(fit)
  for(const above of [el.parentElement,...Array.from(el.parentElement?.children??[]).filter(c=>c!==el)])if(above)watch.observe(above)
  window.addEventListener('resize',fit)
  fit()
  stop.current=()=>{watch.disconnect();window.removeEventListener('resize',fit)}
 },[])
}
