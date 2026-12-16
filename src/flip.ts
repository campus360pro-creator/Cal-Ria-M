'use client'
import {useLayoutEffect,useRef,type RefObject} from 'react'
/** FLIP: when `dep` changes, every [data-flip] child glides from its old spot to its new one. */
export function useFlip(ref:RefObject<HTMLElement|null>,dep:unknown){
 const last=useRef(new Map<string,DOMRect>())
 useLayoutEffect(()=>{
  const root=ref.current;if(!root)return
  const calm=document.documentElement.dataset.motion==='calm'||matchMedia('(prefers-reduced-motion: reduce)').matches
  const next=new Map<string,DOMRect>()
  root.querySelectorAll<HTMLElement>('[data-flip]').forEach(el=>{
   const key=el.dataset.flip!,box=el.getBoundingClientRect(),was=last.current.get(key)
   next.set(key,box)
   if(calm)return
   if(!was){if(last.current.size)el.animate([{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'none'}],{duration:320,easing:'cubic-bezier(.2,.8,.2,1)'});return}
   const dx=was.left-box.left,dy=was.top-box.top
   if(Math.abs(dx)<1&&Math.abs(dy)<1)return
   el.animate([{transform:`translate(${dx}px,${dy}px) scale(1.03)`,boxShadow:'0 18px 34px -18px rgba(0,0,0,.35)'},{transform:'none',boxShadow:'none'}],{duration:520,easing:'cubic-bezier(.3,1.25,.5,1)'})
  })
  last.current=next
 },[ref,dep])
}
