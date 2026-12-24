'use client'
import {useEffect,useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {Accordion,AccordionItem} from '@/components/base/accordion/accordion'
import {NumberField} from '@/components/base/number-field/number-field'
import {Button} from '@/components/base/buttons/button'
import {Input} from '@/components/base/input/input'
import {Select,SelectItem} from '@/components/base/select/select'
import {Switch} from '@/components/base/switch/switch'
import {uid} from '../crm'
import type {QuoteDraft,QuoteLine,QuotePackage} from './contracts'
import {calculate} from './model'
import type {QuoteDesk} from './quote-desk'
import {inr,PackageComparison} from './quote-document'
import {ArrangeControls} from './quote-arrange'
import {listed,type LiveQuotes} from '../api/quotations'
import {withCurrentRules,withDemoRules} from './quote-themes'
import {NewerPrices,PriceSources} from './quote-price-sources'
import {repriced} from './quote-pricing'
import {Feedback,useFeedback} from './ui'

type Gst='added'|'included'|'none'
const gstOf=(draft:QuoteDraft):Gst=>draft.taxInclusive?'included':!draft.template.showTax&&draft.packages.every(p=>p.lines.every(l=>!l.tax))?'none':'added'

/** GST on top, inside the rates, or not charged. Turning it on fills only lines that have no tax yet. */
function withGst(draft:QuoteDraft,mode:Gst,standard:number|null):QuoteDraft{
 const tax=(l:QuoteLine)=>mode==='none'?0:l.tax||standard
 return {...draft,taxInclusive:mode==='included',template:{...draft.template,showTax:mode!=='none'},packages:draft.packages.map(p=>({...p,lines:p.lines.map(l=>({...l,tax:tax(l)}))}))}
}

const GST_WORDS:Record<Gst,string>={added:'GST added to the rates',included:'GST included in the rates',none:'No GST'}
const gstSummary=(draft:QuoteDraft)=>[GST_WORDS[gstOf(draft)],draft.categoryDiscount?.percent?`${draft.categoryDiscount.percent}% category discount`:'',draft.discount?`${draft.discount}% overall discount`:''].filter(Boolean).join(' · ')

/** The server's own arithmetic for what is on screen, asked for after typing pauses. */
function ServerCheck({live,draft,pkg}:{live:LiveQuotes;draft:QuoteDraft;pkg:QuotePackage}){
 const [settled,setSettled]=useState(draft)
 useEffect(()=>{const id=window.setTimeout(()=>setSettled(draft),600);return ()=>window.clearTimeout(id)},[draft])
 const {data,isError}=useQuery({queryKey:[...live.key,'calculate',settled],queryFn:()=>live.calculate(settled),placeholderData:previous=>previous})
 const server=data?.packages.find(p=>p.id===pkg.id)
 if(isError)return <p className="text-caption-1-medium text-text-secondary" role="status">The server could not check the total. It is calculated again when you save.</p>
 if(!server||settled!==draft)return <p className="text-caption-1-medium text-text-secondary" role="status">Checking the total…</p>
 return <p className="text-caption-1-medium text-text-secondary" role="status">Server total: {inr(server.total/100)}</p>
}

/** The choices that are not typed on the document itself. */
export function QuoteDetailsPanel({desk,draft,pkg,change,selectPackage,pickCustomer,issues}:{desk:QuoteDesk;draft:QuoteDraft;pkg:QuotePackage;change:(update:(draft:QuoteDraft)=>QuoteDraft,typing?:boolean)=>void;selectPackage:(index:number)=>void;pickCustomer:()=>void;issues:string[]}){
 const totals=calculate(draft,pkg),index=draft.packages.indexOf(pkg)
 const feedback=useFeedback()
 /** Catalogue prices are not all in the browser: those of this quotation are fetched, then every line is priced again. */
 const setCustomerType=(key:string)=>feedback.run(async()=>{
  const known=new Set(desk.b.prices.map(p=>p.id)),missing=[...new Set(draft.packages.flatMap(p=>p.lines).flatMap(l=>l.priceItemId&&!known.has(l.priceItemId)?[l.priceItemId]:[]))]
  const found=desk.live&&missing.length?(await desk.live.pricesOf(missing)).items.map(listed):[]
  change(d=>repriced(d,[...desk.b.prices,...found],desk.customerTypes,key))
 })
 const set=(patch:Partial<QuoteDraft>)=>change(d=>({...d,...patch}),true)
 return <div className="qs-steps">
  <section className="qs-row"><div className="qs-body">
   <h3>Customer</h3><p>{draft.customer||'No customer yet'}</p>
   <div><Button size="small" variant="secondary" onClick={pickCustomer}>{draft.customer?'Change customer':'Choose a customer'}</Button></div>
   <Select label="Customer type" value={draft.customerType??desk.customerTypes[0]?.key} isDisabled={feedback.busy} onChange={key=>{if(key!==null)void setCustomerType(String(key))}}>{desk.customerTypes.map(t=><SelectItem key={t.key} id={t.key}>{t.name}</SelectItem>)}</Select>
   <Feedback error={feedback.error}/>
   <p>Items from your price list change to this customer’s price. Rates you typed stay.</p>
   {desk.live&&<NewerPrices live={desk.live} desk={desk} draft={draft} change={change}/>}
   <PriceSources draft={draft}/>
  </div></section>
  <section className="qs-row"><div className="qs-body">
   <Accordion variant="separated" indicator="plus" defaultExpandedKeys={['gst']}><AccordionItem id="gst" title="GST and discount" description={gstSummary(draft)}><div className="qs-body">
   {draft.categoryDiscount&&<p>Customer category discount: <strong>{draft.categoryDiscount.name}, {draft.categoryDiscount.percent}%</strong>. It is applied once, apart from the overall discount.</p>}
   <Select label="GST" value={gstOf(draft)} onChange={key=>{if(key!==null)change(d=>withGst(d,key as Gst,desk.live?.setup?.profile.defaultTaxPercent??null))}}><SelectItem id="added">Added to the rates</SelectItem><SelectItem id="included">Included in the rates</SelectItem><SelectItem id="none">No GST</SelectItem></Select>
   <NumberField label="Discount on the whole quotation (%)" minValue={0} maxValue={100} value={draft.discount} onChange={value=>set({discount:Number.isFinite(value)?value:0})}/>
   <Switch isSelected={draft.round} onChange={round=>change(d=>({...d,round}))}>Round to the nearest rupee</Switch>
   </div></AccordionItem></Accordion>
   {(desk.live?.setup||desk.b.quoteRules)&&<div><Button size="small" variant="secondary" onClick={()=>change(d=>desk.live?.setup?withCurrentRules(d,desk.live.setup.profile):withDemoRules(d,desk.b.quoteRules!))}>Apply current rules</Button><p>Updates the logo, watermark, tax and exclusive wording and category discount to what Rules says now.</p></div>}
  </div></section>
  <section className="qs-row"><div className="qs-body">
   <Accordion variant="separated" indicator="plus"><AccordionItem id="arrange" title="Move and align" description="Name, customer, table and totals"><ArrangeControls draft={draft} change={change}/></AccordionItem></Accordion>
  </div></section>
  <section className="qs-row"><div className="qs-body">
   <h3>Payment and follow-up</h3>
   <NumberField label="Advance (INR)" minValue={0} value={draft.advance} onChange={value=>set({advance:Number.isFinite(value)?value:0})}/>
   <Input type="date" label="Follow-up date" value={draft.followUp} onChange={followUp=>set({followUp})}/>
  </div></section>
  <section className="qs-row"><div className="qs-body">
   <h3>Options to choose from</h3>
   {draft.packages.length>1&&<Select label="Showing" value={pkg.id} onChange={key=>selectPackage(Math.max(0,draft.packages.findIndex(p=>p.id===key)))}>{draft.packages.map(p=><SelectItem key={p.id} id={p.id}>{p.name||'Unnamed option'}</SelectItem>)}</Select>}
   {draft.packages.length>1&&<Input label="Option name" value={pkg.name} onChange={name=>change(d=>({...d,packages:d.packages.map(p=>p.id===pkg.id?{...p,name}:p)}),true)}/>}
   <div className="flex flex-wrap gap-2">
    <Button size="small" variant="secondary" disabled={draft.packages.length>=3} onClick={()=>{const name=['Economy','Standard','Premium'].find(x=>!draft.packages.some(p=>p.name===x))??'Alternative';change(d=>({...d,packages:[...d.packages,{...structuredClone(pkg),id:uid(),name}]}));selectPackage(draft.packages.length)}}>Add another option</Button>
    {draft.packages.length>1&&<Button size="small" variant="secondary" onClick={()=>{change(d=>({...d,packages:d.packages.filter(p=>p.id!==pkg.id)}));selectPackage(Math.max(0,index-1))}}>Remove this option</Button>}
   </div>
   {draft.packages.length>1&&<details><summary>Compare options</summary><PackageComparison draft={draft}/></details>}
  </div></section>
  <div className="qs-total"><span>Grand total</span><strong>{inr(totals.total)}</strong></div>
  {desk.live&&<ServerCheck live={desk.live} draft={draft} pkg={pkg}/>}
  {issues.length>0&&<p className="text-body-2-regular text-text-secondary">Still to confirm: {issues.slice(0,2).join(' · ')}</p>}
 </div>
}
