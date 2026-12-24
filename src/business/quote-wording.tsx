'use client'
import {RiAddLine,RiCloseLine} from '@remixicon/react'
import type {QuoteDraft} from './contracts'
import {PaperText} from './paper-fields'
import type {PaperEdit} from './quote-document'

/** A fixed wording of a theme, as this quotation has it: the theme's own, what was typed over it, or '' when deleted. */
export const wordOf=(draft:QuoteDraft,key:string,standard:string)=>draft.wording?.[key]??standard

/** The wording on the page. While editing it can be retyped, deleted and brought back; a deleted one is not printed. */
export function Word({draft,edit,k,standard,label}:{draft:QuoteDraft;edit?:PaperEdit;k:string;standard:string;label:string}){
 const value=wordOf(draft,k,standard)
 if(!edit)return value||null
 const set=(next:string|undefined,typing=false)=>edit.change(d=>{
  const wording={...d.wording}
  if(next===undefined)delete wording[k];else wording[k]=next
  return {...d,wording}
 },typing)
 if(draft.wording?.[k]==='')return <button type="button" className="paper-restore" onClick={()=>set(undefined)}><RiAddLine size={11} aria-hidden/> {label}</button>
 return <span className="paper-word">
  <PaperText label={label} value={value} onChange={next=>set(next,true)} placeholder={label} maxLength={2000}/>
  <button type="button" className="paper-x" aria-label={'Delete '+label} title={'Delete '+label} onClick={()=>set('')}><RiCloseLine size={11} aria-hidden/></button>
 </span>
}
