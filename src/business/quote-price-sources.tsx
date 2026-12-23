'use client'
import {useQuery} from '@tanstack/react-query'
import {Accordion,AccordionItem} from '@/components/base/accordion/accordion'
import {Button} from '@/components/base/buttons/button'
import {useOpenSource} from '../api/catalogues'
import {listed,type LiveQuotes} from '../api/quotations'
import type {QuoteDraft,QuoteLine} from './contracts'
import type {QuoteDesk} from './quote-desk'
import {inr} from './quote-document'
import {priceFor} from './quote-pricing'
import {Feedback,useFeedback} from './ui'

const SAID:Record<string,string>={'Manual entry':'Typed by hand','Stated in the request':'From the customer’s request','To confirm':'No price yet'}
/** Where a line's rate came from, in the member's words. */
export const sourceOf=(l:QuoteLine)=>l.origin?`${l.origin.brand} ${l.origin.catalogue}, version ${l.origin.version}, page ${l.origin.page}, row ${l.origin.row}`:SAID[l.priceSource]??l.priceSource
const differs=(l:QuoteLine)=>l.listRate!==undefined&&l.rate!==null&&l.rate!==l.listRate

/** Every line's price source, and where it differs from the list. Shown to the business, never printed. */
export function PriceSources({draft}:{draft:QuoteDraft}){
 const open=useOpenSource(),feedback=useFeedback()
 const lines=draft.packages.flatMap(p=>p.lines).filter(l=>l.description.trim())
 if(!lines.length)return null
 return <Accordion variant="separated" indicator="plus"><AccordionItem id="sources" title="Where the prices come from">
  <Feedback error={feedback.error}/>
  <ul className="qs-sources">{lines.map(l=><li key={l.id}><strong>{l.description}</strong><span>{sourceOf(l)}{l.origin&&<> · <button type="button" className="text-link" onClick={()=>void feedback.run(()=>open(l.origin!.fileId,l.origin!.page))}>Open page</button></>}</span>{differs(l)&&<span className="text-text-error-primary">{inr(l.rate!)} instead of the list price {inr(l.listRate!)}</span>}</li>)}</ul>
 </AccordionItem></Accordion>
}

/** Offers the prices of a newer approved list. Typed and stated rates are never touched. */
export function NewerPrices({live,desk,draft,change}:{live:LiveQuotes;desk:QuoteDesk;draft:QuoteDraft;change:(update:(draft:QuoteDraft)=>QuoteDraft)=>void}){
 const ids=[...new Set(draft.packages.flatMap(p=>p.lines).flatMap(l=>l.origin&&l.priceItemId?[l.priceItemId]:[]))].sort()
 const {data}=useQuery({queryKey:[...live.key,'newer-prices',ids],enabled:ids.length>0,queryFn:()=>live.pricesOf(ids)})
 const newer=new Map(data?.newer.map(n=>[n.id,n.item]))
 const count=draft.packages.flatMap(p=>p.lines).filter(l=>l.priceItemId&&newer.has(l.priceItemId)).length
 if(!count)return null
 const update=()=>change(d=>({...d,packages:d.packages.map(p=>({...p,lines:p.lines.map(l=>{const item=l.priceItemId?newer.get(l.priceItemId):undefined;return item?{...l,priceItemId:item.id,origin:item.origin??undefined,...priceFor(listed(item),desk.customerTypes,d.customerType),discount:l.discount}:l})}))}))
 return <div className="business-warning" role="note"><p>{count===1?'1 item has':`${count} items have`} a price in a newer approved list.</p><Button size="small" variant="secondary" onClick={update}>Use the new prices</Button></div>
}
