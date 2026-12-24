'use client'
import {useEffect,useRef,useState,type ReactNode} from 'react'

const MIN=25,MAX=75
const within=(percent:number)=>Math.min(MAX,Math.max(MIN,percent))

/** Two columns with a bar between them that is dragged (or moved with the arrow keys) to make either side wider. */
export function SplitPane({left,right,store,initial=50}:{left:ReactNode;right:ReactNode;store:string;initial?:number}){
 const [split,setSplit]=useState(initial),box=useRef<HTMLDivElement>(null)
 useEffect(()=>{const saved=Number(window.localStorage.getItem(store));if(saved)setSplit(within(saved))},[store])
 const move=(percent:number)=>{const next=Math.round(within(percent));setSplit(next);window.localStorage.setItem(store,String(next))}
 const drag=(e:React.PointerEvent)=>{
  const area=box.current?.getBoundingClientRect()
  if(area&&e.currentTarget.hasPointerCapture(e.pointerId))move((e.clientX-area.left)/area.width*100)
 }
 return <div ref={box} className="split-pane" style={{'--split':split+'%'} as React.CSSProperties}>
  <div>{left}</div>
  <div className="split-bar" role="separator" aria-orientation="vertical" aria-label="Drag to resize the template preview" aria-valuenow={split} aria-valuemin={MIN} aria-valuemax={MAX} tabIndex={0}
   onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={drag}
   onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(split-3)}if(e.key==='ArrowRight'){e.preventDefault();move(split+3)}}}/>
  <div>{right}</div>
 </div>
}

/** The same bar between the two columns of a grid that already exists: it sets `--split` on the grid. */
export function DragBar({store,label,initial=35}:{store:string;label:string;initial?:number}){
 const [split,setSplit]=useState(initial),bar=useRef<HTMLDivElement>(null)
 useEffect(()=>{const saved=Number(window.localStorage.getItem(store));if(saved)setSplit(within(saved))},[store])
 useEffect(()=>{bar.current?.parentElement?.style.setProperty('--split',split+'%')},[split])
 const move=(percent:number)=>{const next=Math.round(within(percent));setSplit(next);window.localStorage.setItem(store,String(next))}
 return <div ref={bar} className="split-bar drag-bar" role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={split} aria-valuemin={MIN} aria-valuemax={MAX} tabIndex={0}
  onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId)}}
  onPointerMove={e=>{const area=e.currentTarget.parentElement?.getBoundingClientRect();if(area&&e.currentTarget.hasPointerCapture(e.pointerId))move((e.clientX-area.left)/area.width*100)}}
  onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(split-3)}if(e.key==='ArrowRight'){e.preventDefault();move(split+3)}}}/>
}
