'use client'
import {useState} from 'react'
import {RiAddLine,RiDeleteBinLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {Input} from '@/components/base/input/input'
import type {QuoteDraft,QuoteLine} from './contracts'
import {blankLine} from './model'
import {inr} from './quote-document'
import {calculate} from './quote-pricing'

const complete=(l:QuoteLine)=>!!l.description.trim()&&!!l.unit.trim()&&l.quantity>0&&l.rate!==null&&l.tax!==null

/** What a quotation cannot do without. Decided here from the draft, never by the AI. */
export const missingDetails=(draft:QuoteDraft)=>[
 !draft.customer.trim()&&'Customer name',
 !draft.packages[0].lines.some(l=>l.description.trim())&&'At least one item',
 ...draft.packages[0].lines.filter(l=>l.description.trim()&&!complete(l)).map(l=>[l.description,[!(l.quantity>0)&&'quantity',l.rate===null&&'rate',l.tax===null&&'GST %'].filter(Boolean).join(', ')].join(': ')),
].filter((x):x is string=>!!x)

const number=(value:string)=>value.trim()===''||!Number.isFinite(Number(value))||Number(value)<0?null:Number(value)

/** Asks for whatever the request did not say, before the quotation is opened. */
export function QuoteFollowUp({draft,questions,onDone,onBack}:{draft:QuoteDraft;questions:string[];onDone:(draft:QuoteDraft)=>void;onBack:()=>void}){
 const [next,setNext]=useState(()=>{
  const copy=structuredClone(draft)
  if(!copy.packages[0].lines.some(l=>l.description.trim()))copy.packages[0].lines=[{...blankLine(),quantity:0}]
  return copy
 })
 const lines=next.packages[0].lines,missing=missingDetails(next)
 const setLines=(update:(lines:QuoteLine[])=>QuoteLine[])=>setNext(d=>({...d,packages:d.packages.map((p,i)=>i===0?{...p,lines:update(p.lines)}:p)}))
 const change=(id:string,patch:Partial<QuoteLine>)=>setLines(all=>all.map(l=>l.id===id?{...l,...patch}:l))
 const field=(line:QuoteLine,label:string,value:string,save:(value:string)=>void,needed:boolean,numeric=false)=><label className="qf-field">
  <span>{label}{needed&&<em> · needed</em>}</span>
  <input aria-label={`${label} for ${line.description||'new item'}`} aria-invalid={needed} inputMode={numeric?'decimal':'text'} defaultValue={value} onChange={e=>save(e.target.value)}/>
 </label>
 return <div className="quotation-entry quotation-quiet"><div className="quotation-entry-content qs-start">
  <div className="flex flex-col gap-2"><h1 className="text-title-1-medium text-text-primary">A few details are missing.</h1><p className="text-body-regular text-text-secondary">Answer these and the quotation is created.</p></div>
  {questions.length>0&&<ul className="list-disc ps-5 text-body-2-regular text-text-secondary" aria-label="Questions">{questions.map(q=><li key={q}>{q}</li>)}</ul>}
  <section className="qs-step"><div className="qs-body">
   <Input label="Customer name" value={next.customer} onChange={customer=>setNext(d=>({...d,customer}))} hint={next.customer.trim()?undefined:'Needed'}/>
   {lines.map(line=><div key={line.id} className="qf-line">
    {field(line,'Item',line.description,description=>change(line.id,{description}),!line.description.trim())}
    {field(line,'Quantity',line.quantity>0?String(line.quantity):'',v=>change(line.id,{quantity:number(v)??0}),!(line.quantity>0),true)}
    {field(line,'Unit',line.unit,unit=>change(line.id,{unit}),!line.unit.trim())}
    {field(line,'Rate (INR)',line.rate===null?'':String(line.rate),v=>change(line.id,{rate:number(v),priceSource:'Manual entry',priceItemId:undefined,fixedPrice:undefined}),line.rate===null,true)}
    {field(line,'GST %',line.tax===null?'':String(line.tax),v=>change(line.id,{tax:number(v)===null?null:Math.min(100,number(v)!)}),line.tax===null,true)}
    {lines.length>1&&<Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={'Remove '+(line.description||'item')} onClick={()=>setLines(all=>all.filter(l=>l.id!==line.id))}/>}
   </div>)}
   <div><Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={()=>setLines(all=>[...all,{...blankLine(),quantity:0}])}>Add item</Button></div>
   <p className="text-body-medium text-text-primary" role="status">{missing.length?`Still needed: ${missing.join(' · ')}`:`All set. Total ${inr(calculate(next,next.packages[0]).total)}`}</p>
  </div></section>
  <div className="flex flex-wrap gap-2">
   <Button disabled={missing.length>0} onClick={()=>onDone(next)}>Create quotation</Button>
   <Button variant="secondary" onClick={()=>onDone(next)}>Fill the rest in the editor</Button>
   <Button variant="ghost" onClick={onBack}>Back</Button>
  </div>
 </div></div>
}
