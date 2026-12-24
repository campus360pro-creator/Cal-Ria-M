'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import type {PriceItem,Quote,QuoteDraft,QuoteState} from '../business/contracts'
import {api,keys,type Req,type Res} from './client'
import {allPages} from './paging'
import {useLive} from './session'
import {asBase64} from './stored-files'

type ApiQuote = Res<'quoteList'>['items'][number]
type ApiQuoteDetail = Res<'quoteGet'>
type ApiPrice = Res<'priceItemList'>['items'][number]
type PriceInput = Req<'priceItemCreate'>['items'][number]
export type QuotationSetup = Res<'quotationSetup'>
export type QuotationProfile = QuotationSetup['profile']
export type LearnedStyle = Res<'quoteLearnStyle'>
export type QuoteAction = Req<'quoteAction'>['action']
export type ReadResult = Res<'quoteReadReference'>
export type UsablePrice = Res<'priceSearch'>['items'][number]
export type KnowledgePreview = Res<'knowledgeRead'>

const STATES:Record<ApiQuote['state'],QuoteState> = {draft:'Draft',pending_approval:'Pending approval',approved:'Approved',sent:'Sent',accepted:'Accepted',rejected:'Rejected',revision_requested:'Revision requested'}
const rupees = (paise:number) => paise/100
const paise = (amount:number) => Math.round(amount*100)
const someone = (name:string|null) => name??'Former member'

/** An API quotation in the shape the quotation screens render. Images are loaded where they are shown, by the ids each version saved. */
function toQuote(q:ApiQuote|ApiQuoteDetail):Quote{
 const versions = 'versions' in q?q.versions:[q.current], events = 'events' in q?q.events:[]
 return {
  id:q.id,number:q.number,industry:'',created:q.createdAt,actor:someone(q.createdBy),state:STATES[q.state],rowVersion:q.rowVersion,
  versions:versions.map(v=>({number:v.number,created:v.createdAt,actor:someone(v.createdBy),reason:v.reason,draft:v.draft as QuoteDraft})),
  events:events.map(e=>({date:e.at,actor:someone(e.actor),message:e.message,version:e.version})),
  deliveredVersion:q.sentVersion??undefined,archivedAt:q.archivedAt??undefined,
 }
}
const withImages = (d:QuoteDraft,logoData?:string,image?:string):QuoteDraft => ({...d,template:{...d.template,logoData,watermarkData:undefined},...(d.property?{property:{...d.property,image}}:{})})
/** Images stay in the browser: they are never part of a saved version or of an assistant request. */
const toApiDraft = (d:QuoteDraft) => ({...withImages(d),packages:d.packages.map(p=>({...p,lines:p.lines.map(l=>({...l,length:l.length||null,width:l.width||null}))}))}) as Req<'quoteCreate'>['draft']

const toPrice = (p:ApiPrice):PriceItem => ({
 id:p.id,name:p.name,category:p.category,unit:p.unit,cost:rupees(p.costPaise),rate:rupees(p.ratePaise),tax:p.taxPercent,effective:p.effectiveFrom,validUntil:p.validUntil??'',
 status:p.status==='approved'?'Approved':'Pending',version:p.rowVersion,source:p.source,hsn:p.hsn??undefined,length:p.length,width:p.width,
 tierRates:Object.fromEntries(Object.entries(p.tierRatesPaise).map(([k,v])=>[k,rupees(v)])),
})
/** A price found on the server, in the shape the pricing rules take. */
export const listed = (p:UsablePrice):PriceItem => ({id:p.id,name:p.title,category:p.category,unit:p.unit,cost:rupees(p.costPaise),rate:rupees(p.ratePaise),tax:p.taxPercent??0,effective:p.effectiveFrom,validUntil:p.validUntil??'',status:'Approved',version:1,source:p.source,hsn:p.hsn??undefined,length:p.length,width:p.width,tierRates:Object.fromEntries(Object.entries(p.tierRatesPaise).map(([k,v])=>[k,rupees(v)]))})
const toPriceInput = (p:PriceItem):PriceInput => ({
 name:p.name.trim(),category:p.category,unit:p.unit.trim(),hsn:p.hsn?.trim()||null,costPaise:paise(p.cost),ratePaise:paise(p.rate),taxPercent:p.tax,effectiveFrom:p.effective,validUntil:p.validUntil||null,
 length:p.length||null,width:p.width||null,tierRatesPaise:Object.fromEntries(Object.entries(p.tierRates??{}).map(([k,v])=>[k,paise(v)])),
})

/** Price items loaded into the price book screen. The server searches all of them when a quotation is priced. */
export const PRICE_LIMIT = 5000

export const PHOTO = /\.(png|jpe?g|webp)$/i
/** Longest side sent for reading: enough for handwriting, a fraction of a phone photo's size. */
const PHOTO_SIDE = 2000
/** Redraws a photo smaller. This also drops its metadata, such as where it was taken. */
export async function smallPhoto(file:File){
 const image = await createImageBitmap(file).catch(()=>{throw Error('This photo could not be opened. Use a JPG or PNG.')})
 const ratio = Math.min(1,PHOTO_SIDE/Math.max(image.width,image.height))
 const canvas = document.createElement('canvas')
 canvas.width = Math.max(1,Math.round(image.width*ratio))
 canvas.height = Math.max(1,Math.round(image.height*ratio))
 canvas.getContext('2d')?.drawImage(image,0,0,canvas.width,canvas.height)
 return new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('This photo could not be prepared.')),'image/jpeg',0.85))
}

/** Quotations, prices and setup of the signed-in business unit, and every write. Null in demo mode. */
export function useLiveQuotes(){
 const live = useLive(), client = useQueryClient()
 const unitId = live?.unit.id??'', base = `/v1/business-units/${unitId}`
 const unitKey = keys.unit(live?.session.org.id??'',unitId)
 const enabled = Boolean(live)
 const setup = useQuery({queryKey:[...unitKey,'quotes','setup'],enabled,queryFn:()=>api<QuotationSetup>('GET',`${base}/quotation/setup`)})
 // shortcut: the register searches and counts the latest 500 quotations in the browser; page on the server (as leads do) past that.
 const list = useQuery({queryKey:[...unitKey,'quotes','list'],enabled,queryFn:()=>allPages<ApiQuote>(`${base}/quotes`,{},500)})
 const prices = useQuery({queryKey:[...unitKey,'quotes','prices'],enabled,queryFn:()=>allPages<ApiPrice>(`${base}/price-items`,{},PRICE_LIMIT)})
 if(!live) return null
 const run = async<T,>(work:Promise<T>) => {try{return await work}finally{await client.invalidateQueries({queryKey:unitKey})}}
 return {
  /** Start of every query key of this business unit, so its data is never shown in another one and every save refreshes it. */
  key:unitKey,
  setup:setup.data,
  quotes:(list.data??[]).map(toQuote),
  prices:(prices.data??[]).map(toPrice),
  loading:setup.isPending||list.isPending||prices.isPending,
  error:setup.error??list.error??prices.error,
  save:async(quote:Quote|undefined,draft:QuoteDraft,reason:string) => {
   const body = {draft:toApiDraft(draft),reason}
   return toQuote(await run(quote
    ?api<Res<'quoteSave'>>('PUT',`${base}/quotes/${quote.id}`,{ifMatch:quote.rowVersion,body})
    :api<Res<'quoteCreate'>>('POST',`${base}/quotes`,{body})))
  },
  act:async(quote:Quote,action:QuoteAction,note='') => toQuote(await run(api<Res<'quoteAction'>>('POST',`${base}/quotes/${quote.id}/actions`,{ifMatch:quote.rowVersion,body:{action,note}}))),
  /** Items already on the list (same name and unit) are left as they are. Approving is for items the member chose to use now. */
  addPrices:(items:PriceItem[],source:string,approve=false) => run((async()=>{
   const known=new Set((prices.data??[]).map(p=>(p.name+'|'+p.unit).toLowerCase()))
   const fresh=items.filter(p=>!known.has((p.name.trim()+'|'+p.unit.trim()).toLowerCase()))
   for(let at=0;at<fresh.length;at+=500){
    const {items:saved}=await api<Res<'priceItemCreate'>>('POST',`${base}/price-items`,{body:{source,items:fresh.slice(at,at+500).map(toPriceInput)}})
    if(approve)for(let i=0;i<saved.length;i+=8)await Promise.all(saved.slice(i,i+8).map(p=>api('POST',`${base}/price-items/${p.id}/approve`,{ifMatch:p.rowVersion})))
   }
   return fresh.length
  })()),
  deletePrice:(item:PriceItem) => run(api('DELETE',`${base}/price-items/${item.id}`,{ifMatch:item.version})),
  approvePrices:(items:PriceItem[]) => run((async()=>{
   for(let i=0;i<items.length;i+=8)await Promise.all(items.slice(i,i+8).map(p=>api('POST',`${base}/price-items/${p.id}/approve`,{ifMatch:p.version})))
  })()),
  savePrice:(item:PriceItem,isNew:boolean,approve:boolean) => run((async()=>{
   const saved = isNew
    ?(await api<Res<'priceItemCreate'>>('POST',`${base}/price-items`,{body:{source:item.source,items:[toPriceInput(item)]}})).items[0]
    :await api<Res<'priceItemUpdate'>>('PUT',`${base}/price-items/${item.id}`,{ifMatch:item.version,body:toPriceInput(item)})
   if(approve) await api('POST',`${base}/price-items/${saved.id}/approve`,{ifMatch:saved.rowVersion})
  })()),
  saveProfile:(profile:QuotationProfile) => run(api('PUT',`${base}/settings/quotation_profile`,{body:{value:profile}})),
  saveRules:(value:QuotationSetup['approvalRules']) => run(api('PUT',`${base}/settings/approval_rules`,{body:{value}})),
  /** Text of a document, photo or voice note, for the member to correct before it is used. */
  read:async(file:File) => {
   const photo = PHOTO.test(file.name)
   const data = await asBase64(photo?await smallPhoto(file):file)
   return api<ReadResult>('POST',`${base}/quotation/assistant/read`,{body:{fileName:photo?file.name.replace(PHOTO,'.jpg'):file.name,data}})
  },
  calculate:(draft:QuoteDraft) => api<Res<'quoteCalculate'>>('POST',`${base}/quotation/calculate`,{body:{draft:toApiDraft(draft)}}),
  assist:async(instructions:string,draft:QuoteDraft,packageIndex:number) => {
   const r = await api<Res<'quoteAssist'>>('POST',`${base}/quotation/assistant/propose`,{body:{instructions,draft:toApiDraft(draft),packageIndex}})
   return {changes:r.changes,questions:r.questions,draft:withImages(r.draft as QuoteDraft,draft.template.logoData,draft.property?.image)}
  },
  agent:async(message:string,history:Req<'quoteAgent'>['history'],draft:QuoteDraft,packageIndex:number) => {
   const r = await api<Res<'quoteAgent'>>('POST',`${base}/quotation/assistant/agent`,{body:{message,history,draft:toApiDraft(draft),packageIndex}})
   return {...r,draft:r.draft?withImages(r.draft as QuoteDraft,draft.template.logoData,draft.property?.image):null}
  },
  knowledge:(q:string) => api<Res<'knowledgeList'>>('GET',`${base}/quotation/knowledge`,{query:q?{q}:{}}),
  readKnowledge:async(file:File) => {
   const photo = PHOTO.test(file.name)
   const data = await asBase64(photo?await smallPhoto(file):file)
   return api<KnowledgePreview>('POST',`${base}/quotation/knowledge/read`,{body:{fileName:photo?file.name.replace(PHOTO,'.jpg'):file.name,data}})
  },
  saveKnowledge:(d:KnowledgePreview) => api<Res<'knowledgeSave'>>('POST',`${base}/quotation/knowledge`,{body:{name:d.name.trim(),kind:d.kind,customerName:d.customerName.trim(),text:d.text.trim()}}),
  deleteKnowledge:(id:string) => api('DELETE',`${base}/quotation/knowledge/${id}`),
  learn:(samples:{name:string;text:string}[]) => api<LearnedStyle>('POST',`${base}/quotation/assistant/learn`,{body:{samples}}),
  uploadImage:async(file:File) => api<Res<'brandImageUpload'>>('POST',`${base}/files`,{body:{fileName:file.name,data:await asBase64(file)}}),
  /** Approved prices that fit a text, supplier catalogues included. */
  findPrices:(q:string) => api<Res<'priceSearch'>>('GET',`${base}/quotation/prices`,{query:{q}}).then(r=>r.items),
  /** The prices lines were taken from, and what newer approved lists say. */
  pricesOf:(ids:string[]) => api<Res<'priceLookup'>>('POST',`${base}/quotation/prices/lookup`,{body:{ids}}),
  /** What the lead already told us, as the starting requirement of a quotation. */
  requirementsOf:async(leadId:string) => {
   const q = await api<Res<'qualificationGet'>>('GET',`${base}/leads/${leadId}/qualification`)
   return Object.values(q.qualification?.answers??{}).filter(Boolean).join(' · ')
  },
 }
}
export type LiveQuotes = NonNullable<ReturnType<typeof useLiveQuotes>>

/** One quotation with all its versions and history. */
export function useLiveQuote(id:string){
 const live = useLive()
 const unitId = live?.unit.id??''
 const q = useQuery({
  queryKey:[...keys.unit(live?.session.org.id??'',unitId),'quotes','one',id],enabled:Boolean(live&&id),
  queryFn:()=>api<ApiQuoteDetail>('GET',`/v1/business-units/${unitId}/quotes/${id}`),
 })
 return {quote:q.data&&toQuote(q.data),loading:q.isPending,error:q.error}
}
