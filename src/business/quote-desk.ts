'use client'
import {useLiveLeads} from '../api/leads'
import {useLiveQuotes,type QuoteAction} from '../api/quotations'
import type {CustomerType,PriceItem,Quote,QuoteDraft} from './contracts'
import {approvePrices,current,deletePrice,importPrices,manageQuotation,pricesService,quoteService,saveApprovalRules,saveQuoteRules,useBusiness} from './model'
import {simulatedQuoteAssistant} from './quote-assistant'
import {DEFAULT_CUSTOMER_TYPES,DEMO_PROFILE,type RulesProfile} from './quote-themes'
import {categoryDiscountOf} from './quote-pricing'

/** Workflow steps of the demo screens and what they are on the server. */
const LIVE_ACTIONS:Record<string,QuoteAction>={submit:'submit',approve:'approve',reject:'reject',revise:'revise',deliver:'mark_sent',accept:'mark_accepted',decline:'mark_declined',changes:'request_changes'}

/**
 * Everything the quotation screens read and do, in one shape: the signed-in workspace's API, or the browser-only demo.
 * `live` is null in the demo.
 */
export function useQuoteDesk(){
 const demo=useBusiness(),live=useLiveQuotes(),leads=useLiveLeads()
 const {scope,b}=demo
 if(live)return {
  ...demo,live,loading:live.loading||!!leads?.loading,error:live.error,
  data:{...demo.data,leads:leads?.leads??[]},
  b:{...b,quotes:live.quotes,prices:live.prices,qualifications:[],projects:[],templates:[],quoteDefaults:undefined,approvalRules:live.setup?.approvalRules},
  customerTypes:live.setup?.profile.customerTypes??DEFAULT_CUSTOMER_TYPES,
  /** Business rules: the signed-in unit's setup. */
  rules:live.setup&&{
   profile:live.setup.profile as RulesProfile,
   save:async(profile:RulesProfile)=>{await live.saveProfile(profile)},
   logo:async(file:File):Promise<Partial<RulesProfile>>=>({logoFileId:(await live.uploadImage(file)).id}),
  },
  save:live.save,
  act:(quote:Quote,action:string,note?:string)=>live.act(quote,LIVE_ACTIONS[action],note),
  manage:async(quote:Quote,action:'archive'|'restore'|'delete'|'duplicate')=>action==='duplicate'
   ?live.save(undefined,copyOf(quote,'',live.setup?.profile.customerTypes),'Copied from '+quote.number)
   :void await live.act(quote,action),
  saveRules:live.saveRules,savePrice:live.savePrice,addPrices:live.addPrices,approvePrices:live.approvePrices,deletePrice:live.deletePrice,
  propose:async(...[instructions,draft,packageIndex]:[string,QuoteDraft,number,QuoteDraft['template'][]?,PriceItem[]?])=>live.assist(instructions,draft,packageIndex),
 }
 return {
  ...demo,live:null,loading:false,error:null,customerTypes:b.quoteRules?.customerTypes??DEFAULT_CUSTOMER_TYPES,
  rules:{
   profile:b.quoteRules??DEMO_PROFILE,
   save:async(profile:RulesProfile)=>saveQuoteRules(scope,profile),
   logo:async(file:File):Promise<Partial<RulesProfile>>=>({logoData:await smallImage(file)}),
  },
  save:(quote:Quote|undefined,draft:QuoteDraft,reason:string)=>quoteService.save(scope,{id:quote?.id,expectedVersion:quote&&current(quote).number,draft,reason}),
  act:(quote:Quote,action:string,note?:string)=>quoteService.transition(scope,{id:quote.id,expectedVersion:current(quote).number,action,note}),
  manage:async(quote:Quote,action:'archive'|'restore'|'delete'|'duplicate')=>manageQuotation(scope,quote.id,current(quote).number,action),
  saveRules:async(rules:{ownerAbove:number;explainBelowCost:boolean})=>saveApprovalRules(scope,rules),
  savePrice:(item:PriceItem,isNew:boolean,approve:boolean)=>pricesService.save(scope,{...item,status:approve?'Approved':'Pending'},isNew?undefined:item.version),
  addPrices:async(items:PriceItem[],source:string,approve=false)=>importPrices(scope,items.map(item=>({...item,source})),approve),
  deletePrice:async(item:PriceItem)=>deletePrice(scope,item.id),
  approvePrices:async(items:PriceItem[])=>approvePrices(scope,items.map(p=>p.id)),
  propose:async(instructions:string,draft:QuoteDraft,packageIndex:number,templates:QuoteDraft['template'][]=[],prices:PriceItem[]=b.prices)=>({...await simulatedQuoteAssistant.propose({instructions,draft,packageIndex,prices,templates}),questions:[] as string[]}),
 }
}
export type QuoteDesk=ReturnType<typeof useQuoteDesk>

/** The demo keeps the logo in the browser's storage, so it is made small first. */
async function smallImage(file:File){
 const image=await createImageBitmap(file).catch(()=>{throw Error('This image could not be opened. Use a PNG, JPG or WebP.')})
 const ratio=Math.min(1,600/Math.max(image.width,image.height))
 const canvas=document.createElement('canvas')
 canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio))
 canvas.getContext('2d')?.drawImage(image,0,0,canvas.width,canvas.height)
 return canvas.toDataURL('image/png')
}

/** A new draft with another quotation's content and fresh dates. */
export function copyOf(quote:Quote,validUntil='',types:CustomerType[]=[]):QuoteDraft{
 const draft=structuredClone(current(quote).draft)
 // A copy is a new quotation, so its category discount is today's.
 const categoryDiscount=draft.categoryDiscount&&(categoryDiscountOf(types,draft.customerType)??draft.categoryDiscount)
 return {...draft,categoryDiscount,validUntil:validUntil||draft.validUntil,followUp:''}
}
