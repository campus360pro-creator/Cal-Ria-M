'use client'
import {RiAddLine,RiCloseLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import type {QuoteDraft} from './contracts'
import {stockTermsReplaced} from './quote-identity'

export type SectionKey=NonNullable<QuoteDraft['hiddenSections']>[number]
export const SECTION_OF:Record<string,SectionKey>={'Payment schedule':'milestones','Warranty':'warranty','Terms and conditions':'terms','Notes':'notes'}
type Change=(update:(draft:QuoteDraft)=>QuoteDraft)=>void

/** Takes a block off the quotation: its text goes too, so it is not printed. Undo brings both back. */
const without=(key:SectionKey)=>(d:QuoteDraft):QuoteDraft=>({...d,hiddenSections:[...new Set([...d.hiddenSections??[],key])],
 ...(key==='warranty'?{packages:d.packages.map(p=>({...p,warranty:''}))}:{[key]:''})})

export const RemoveSection=({title,change}:{title:string;change:Change})=><button type="button" className="paper-remove" aria-label={'Remove '+title} onClick={()=>change(without(SECTION_OF[title]))}><RiCloseLine size={12} aria-hidden/> Remove</button>

export const isHidden=(draft:QuoteDraft,key:SectionKey)=>!!draft.hiddenSections?.includes(key)||key==='terms'&&stockTermsReplaced(draft)

const textOf=(draft:QuoteDraft,key:SectionKey)=>key==='warranty'?draft.packages.map(p=>p.warranty).join(''):draft[key]
/** A new quotation shows only the wording it was given; the rest is added with its button. */
export function withoutEmptySections(draft:QuoteDraft):QuoteDraft{
 const empty=Object.values(SECTION_OF).filter(key=>!textOf(draft,key).trim())
 return {...draft,hiddenSections:empty}
}

export function HiddenSections({draft,change}:{draft:QuoteDraft;change:Change}){
 const hidden=Object.entries(SECTION_OF).filter(([,key])=>isHidden(draft,key)&&(!textOf(draft,key)||key==='terms'&&stockTermsReplaced(draft)))
 if(!hidden.length)return null
 return <div className="paper-tools">{hidden.map(([title,key])=><Button key={key} size="small" variant="secondary" leadingIcon={RiAddLine} onClick={()=>change(d=>({...d,hiddenSections:d.hiddenSections?.filter(x=>x!==key),...(key==='terms'&&stockTermsReplaced(d)&&{terms:''})}))}>Add {title.toLowerCase()}</Button>)}</div>
}
