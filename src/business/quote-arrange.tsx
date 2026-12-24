'use client'
import {Button} from '@/components/base/buttons/button'
import type {QuoteDraft,TemplateLayout} from './contracts'

const PARTS=[['name','Business name'],['customer','Customer details'],['table','Items table'],['totals','GST, discount and total'],['wording','Terms and other text']] as const
/** Short names that do not collide with the field labels on the page. */
const PART_WORDS={name:'heading name',customer:'recipient block',table:'item table',totals:'sums',wording:'wording'}
const SIDES=[['left','Left'],['center','Center'],['right','Right']] as const

/** Moves parts of the page to the left, middle or right. Only the look changes; "As designed" undoes it. */
export function ArrangeControls({draft,change}:{draft:QuoteDraft;change:(update:(draft:QuoteDraft)=>QuoteDraft)=>void}){
 const layout=draft.template.layout??{}
 const set=(patch:TemplateLayout|undefined)=>change(d=>({...d,template:{...d.template,layout:patch&&{...d.template.layout,...patch}}}))
 return <div className="arrange">
  {PARTS.map(([part,label])=><div key={part} className="arrange-row"><span>{label}</span><div role="radiogroup" aria-label={'Move '+PART_WORDS[part]}>{SIDES.map(([side,name])=><button key={side} type="button" role="radio" aria-checked={layout[part]===side} onClick={()=>set({[part]:side})}>{name}</button>)}</div></div>)}
  <label className="arrange-row"><span>Table width</span><select aria-label="Table width" value={layout.tableWidth??100} onChange={e=>set({tableWidth:Number(e.target.value)})}>{[100,90,80,70,60].map(w=><option key={w} value={w}>{w}%</option>)}</select></label>
  <p>The table moves when it is narrower than the page.</p>
  <div><Button size="small" variant="ghost" onClick={()=>set(undefined)}>As designed</Button></div>
 </div>
}
