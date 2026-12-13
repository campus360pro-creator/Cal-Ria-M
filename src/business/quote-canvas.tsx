'use client'

import {useRef,useState,type ReactNode} from 'react'
import {Button} from '@/components/base/buttons/button'
import {ScrollFade,useScrollFade} from '@/components/foundations/scroll-fade/scroll-fade'
import {RiFullscreenLine,RiSubtractLine,RiAddLine} from '@remixicon/react'

export function QuoteCanvas({children}:{children:ReactNode}){
 const [zoom,setZoom]=useState<number|null>(null)
 const [fitPage,setFitPage]=useState(false)
 const region=useRef<HTMLElement>(null)
 const fade=useScrollFade()
 async function fullscreen(){
  try{
   if(document.fullscreenElement===region.current)await document.exitFullscreen()
   else await region.current?.requestFullscreen()
  }catch{/* The regular canvas remains available when fullscreen is blocked. */}
 }
 return <section ref={region} className="quotation-canvas" aria-label="Quotation preview">
  <div className="quotation-quiet flex flex-wrap items-center justify-between gap-2 border-b border-separator-border px-4 py-2">
   <span className="text-caption-1-semibold text-text-secondary">Document</span>
   <div className="flex items-center gap-1">
    <Button variant="ghost" size="small" iconOnly leadingIcon={RiSubtractLine} aria-label="Zoom out" disabled={(zoom??100)<=50} onClick={()=>{setFitPage(false);setZoom((zoom??100)-10)}}/>
    <Button variant="ghost" size="small" onClick={()=>{setZoom(null);setFitPage(!fitPage)}} aria-pressed={fitPage} aria-label="Fit page to canvas">{zoom===null?(fitPage?'Fit width':'Fit page'):zoom+'%'}</Button>
    <Button variant="ghost" size="small" iconOnly leadingIcon={RiAddLine} aria-label="Zoom in" disabled={(zoom??100)>=150} onClick={()=>{setFitPage(false);setZoom((zoom??100)+10)}}/>
    <Button variant="ghost" size="small" iconOnly leadingIcon={RiFullscreenLine} aria-label="Toggle fullscreen preview" onClick={()=>void fullscreen()}/>
   </div>
  </div>
  <div className="relative min-h-0 flex-1">
   <div className="quotation-canvas-scroll" onScroll={fade.onScroll} tabIndex={0} aria-label="Scrollable document">
    <div className="quotation-sheet" data-fit={fitPage} style={zoom===null?undefined:{zoom:zoom/100}}>{children}</div>
   </div>
   <ScrollFade progress={fade.progress} surfaceClassName="from-background-secondary-default"/>
  </div>
 </section>
}
