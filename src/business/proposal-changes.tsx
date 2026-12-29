import type {QuoteDraft,QuoteLine} from './contracts'
import {calculate,lineAmounts} from './quote-pricing'
import {inr} from './quote-document'

const named=(l:QuoteLine)=>!!l.description.trim()
const same=(a:QuoteLine,b:QuoteLine)=>(['description','specification','quantity','unit','rate','discount','tax','length','width','optional'] as const).every(k=>(a[k]??null)===(b[k]??null))

/** One item's price as it stands: before its discount, and after it. */
function Price({label,line}:{label:string;line:QuoteLine}){
 if(line.rate===null)return <div>{label}: rate not given, so there is no price yet{line.discount?` (${line.discount}% discount will apply)`:''}</div>
 const a=lineAmounts(line)
 return <div>{label}: {line.quantity||0} {line.unit} × {inr(line.rate)} · before discount {inr(a.gross)} · {line.discount?`after ${line.discount}% discount ${inr(a.amount)}`:'no discount'}</div>
}

/** Every item the proposal adds, changes or removes, with its price before and after, then the totals. */
export function ProposalChanges({before,after,index,notes}:{before:QuoteDraft;after:QuoteDraft;index:number;notes:string[]}){
 const was=before.packages[index],now=after.packages[index]
 if(!was||!now)return null
 const old=new Map(was.lines.filter(named).map(l=>[l.id,l])),kept=new Set(now.lines.map(l=>l.id))
 const changed=now.lines.filter(named).filter(l=>!old.has(l.id)||!same(old.get(l.id)!,l))
 const removed=[...old.values()].filter(l=>!kept.has(l.id))
 const names=[...changed,...removed].map(l=>l.description)
 // What the items below already show is not said twice.
 const other=notes.filter(note=>!names.some(name=>note.includes(name)))
 const a=calculate(before,was),b=calculate(after,now)
 const figures=[['Before discount',a.subtotal,b.subtotal],['Discount',a.discount,b.discount],['GST',a.taxes.reduce((s,x)=>s+x.amount,0),b.taxes.reduce((s,x)=>s+x.amount,0)],['Final total',a.total,b.total]] as const
 return <div className="flex flex-col gap-2 text-body-2-regular">
  <ul className="flex flex-col gap-2">
   {changed.map(l=>{const prior=old.get(l.id);return <li key={l.id} className="rounded-lg border border-border-button-default p-2">
    <strong className="text-body-2-medium">{prior?'Change':'Add'}: {l.description}</strong>
    {prior&&prior.description!==l.description&&<div>Name was: {prior.description}</div>}
    {prior&&<Price label="Now" line={prior}/>}
    <Price label={prior?'Proposed':'Price'} line={l}/>
   </li>})}
   {removed.map(l=><li key={l.id} className="rounded-lg border border-border-button-default p-2"><strong className="text-body-2-medium">Remove: {l.description}</strong><Price label="Was" line={l}/></li>)}
  </ul>
  {other.length>0&&<ul className="list-disc ps-4">{other.map((note,i)=><li key={i}>{note}</li>)}</ul>}
  <dl aria-label="Totals before and after">{figures.filter(([label,x,y])=>x||y||label==='Final total').map(([label,x,y])=><div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd className={label==='Final total'?'text-body-2-medium':undefined}>{x===y?inr(y):`${inr(x)} → ${inr(y)}`}</dd></div>)}</dl>
 </div>
}
