'use client'
import {useLiveLeads} from '../api/leads'
import {useLiveQuotes,type QuoteAction} from '../api/quotations'
import type {PriceItem,Quote,QuoteDraft} from './contracts'
import {current,manageQuotation,pricesService,quoteService,saveApprovalRules,useBusiness} from './model'
import {simulatedQuoteAssistant} from './quote-assistant'
import {DEFAULT_CUSTOMER_TYPES} from './quote-themes'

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
  save:live.save,
  act:(quote:Quote,action:string,note?:string)=>live.act(quote,LIVE_ACTIONS[action],note),
  manage:async(quote:Quote,action:'archive'|'restore'|'delete'|'duplicate')=>action==='duplicate'
   ?live.save(undefined,copyOf(quote),'Copied from '+quote.number)
   :void await live.act(quote,action),
  saveRules:live.saveRules,savePrice:live.savePrice,addPrices:live.addPrices,
  propose:async(instructions:string,draft:QuoteDraft,packageIndex:number)=>live.assist(instructions,draft,packageIndex),
 }
 return {
  ...demo,live:null,loading:false,error:null,customerTypes:DEFAULT_CUSTOMER_TYPES,
  save:(quote:Quote|undefined,draft:QuoteDraft,reason:string)=>quoteService.save(scope,{id:quote?.id,expectedVersion:quote&&current(quote).number,draft,reason}),
  act:(quote:Quote,action:string,note?:string)=>quoteService.transition(scope,{id:quote.id,expectedVersion:current(quote).number,action,note}),
  manage:async(quote:Quote,action:'archive'|'restore'|'delete'|'duplicate')=>manageQuotation(scope,quote.id,current(quote).number,action),
  saveRules:async(rules:{ownerAbove:number;explainBelowCost:boolean})=>saveApprovalRules(scope,rules),
  savePrice:(item:PriceItem,isNew:boolean,approve:boolean)=>pricesService.save(scope,{...item,status:approve?'Approved':'Pending'},isNew?undefined:item.version),
  addPrices:async(items:PriceItem[],source:string)=>{for(const item of items)await pricesService.save(scope,{...item,source})},
  propose:async(instructions:string,draft:QuoteDraft,packageIndex:number,templates:QuoteDraft['template'][]=[])=>({...await simulatedQuoteAssistant.propose({instructions,draft,packageIndex,prices:b.prices,templates}),questions:[] as string[]}),
 }
}
export type QuoteDesk=ReturnType<typeof useQuoteDesk>

/** A new draft with another quotation's content and fresh dates. */
export function copyOf(quote:Quote,validUntil=''):QuoteDraft{
 const draft=structuredClone(current(quote).draft)
 return {...draft,validUntil:validUntil||draft.validUntil,followUp:''}
}
