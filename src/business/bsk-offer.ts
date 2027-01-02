import {uid} from '../crm'
import type {QuoteDraft,QuoteLine,QuotePackage} from './contracts'
import {blankLine} from './model'
import {amountInWords,calculate,lineAmounts} from './quote-pricing'
import {cableProduct,type OfferProduct} from './bsk-products'

/** The Blend theme (stored as "offer"): its fixed wording, the reading of a short typed or handwritten request, and the figures both renderers print. */
/** The theme's own wording; each can be changed or deleted on a quotation. */
export const BSK={
 heading:'QUOTATION',to:'To,',subjectLabel:'SUBJECT:',salutation:'Dear Sir,',
 intro:'Thank you for giving us the opportunity to quote for the above, mentioned subject.\nPlease find below our best price offer.',
 termsTitle:'Terms & conditions: -',materialsTitle:'DESCRIPTION OF MATERIALS',
 closing:'We hope the above offer meets your approval and look forward to receiving your esteemed order. However, kindly feel free to contact us for further information/ clarification.',
 signoff:'For,',
 thanks:'Thank you for your business!',
}
/** The four stripes across the top of the letterhead. */
export const STRIPES=['#e6398a','#1b9fd8','#7ab83c','#f2b705']
/** Lines in this section are added after GST, as transport and commissioning are. */
export const CHARGES='After GST'

export const plain=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2})
export const offerDate=(day?:string)=>(day?new Date(day+'T12:00:00'):new Date()).toLocaleDateString('en-GB')
export const words=(amount:number)=>'Rupees '+amountInWords(amount).replace(/ rupees/,'').replace(/(^|[\s-])([a-z])/g,(_,a:string,b:string)=>a+b.toUpperCase()).replace(/\bAnd\b/g,'and')
 .replace(/(Twenty|Thirty|Forty|Fifty|Sixty|Seventy|Eighty|Ninety) (One|Two|Three|Four|Five|Six|Seven|Eight|Nine)\b/g,'$1-$2').replace(/(Thousand|Lakh|Crore) ((?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine) Hundred)(?= Only)/,'$1 and $2')

export const supplyRate=(l:QuoteLine)=>(l.rate??0)-(l.erectionRate??0)
/** A line at one of its rates, sheet size included, before discount. */
export const amountAt=(l:QuoteLine,rate:number|null)=>lineAmounts({...l,rate}).gross
/** The rest of the quantity of a line priced by size: "x 8 x 4 = 416". */
export const sizeText=(l:QuoteLine)=>l.length&&l.width?`x ${l.length} x ${l.width} = ${plain.format(l.quantity*l.length*l.width)}`:''

/** Everything the table and its totals show. The grand total is the quotation's own. */
export function offerFigures(draft:QuoteDraft,pkg:QuotePackage){
 const items=pkg.lines.filter(l=>l.section!==CHARGES&&!l.optional),charges=pkg.lines.filter(l=>l.section===CHARGES&&!l.optional)
 const split=items.some(l=>!!l.erectionRate),totals=calculate(draft,pkg)
 const supply=items.reduce((sum,l)=>sum+amountAt(l,supplyRate(l)),0),erection=items.reduce((sum,l)=>sum+amountAt(l,l.erectionRate??0),0)
 const sections=[...new Set(items.map(l=>l.section??''))]
 const rows=items.map(l=>{
  const group=sections.indexOf(l.section??''),index=items.filter(x=>(x.section??'')===(l.section??'')).indexOf(l)
  return {line:l,no:split&&sections.some(Boolean)?`${group+1}.${index+1}`:`${items.indexOf(l)+1}.`,heading:index===0?l.section??'':''}
 }).sort((a,b)=>sections.indexOf(a.line.section??'')-sections.indexOf(b.line.section??''))
 const after:[string,number][]=[]
 if(totals.discount>0)after.push(['Discount',-totals.discount])
 if(totals.tax>0&&!draft.taxInclusive){
  const rates=[...new Set(items.filter(l=>l.tax).map(l=>l.tax))]
  after.push([rates.length===1?`GST (@${rates[0]}%)`:'GST',totals.tax])
 }
 for(const c of charges)after.push([c.description,amountAt(c,c.rate)])
 return {items,charges,split,rows,supply,erection,after,total:totals.total,net:after.length>0}
}

export interface MaterialRow {kind:'group'|'sub'|'row';cells:string[];lineId:string;at:number}
/** The description of materials of every line, read from "# group | note", "## sub-group | qty" and "item | model | make | qty". */
export function materialRows(pkg:QuotePackage){
 // The main panel is described first, then the sub main, then the rest, whatever order they were listed in.
 const rank=(l:QuoteLine)=>/^main panel/i.test(l.description)?0:/^sub main/i.test(l.description)?1:2
 const rows:MaterialRow[]=[...pkg.lines].sort((a,b)=>rank(a)-rank(b)).flatMap(l=>(l.materials??'').split('\n').flatMap((text,at):MaterialRow[]=>{
  if(!text.trim())return []
  const kind=text.startsWith('## ')?'sub':text.startsWith('# ')?'group':'row'
  return [{kind,cells:text.replace(/^##? /,'').split('|').map(x=>x.trim()),lineId:l.id,at}]
 }))
 return {rows,model:rows.some(r=>r.kind==='row'&&r.cells.length>3)}
}

/** One row of an item's materials replaced, or removed when `cells` is null. */
export function withMaterial(materials:string,row:MaterialRow,cells:string[]|null){
 const lines=materials.split('\n'),mark=row.kind==='group'?'# ':row.kind==='sub'?'## ':''
 lines.splice(row.at,1,...(cells?[mark+cells.map(c=>c.replace(/[|\n]/g,' ')).join('|')]:[]))
 return lines.join('\n')
}

/** "Panels Part: 50% …" — the part names are printed in their own colour. */
export const termLines=(terms:string)=>terms.split('\n').map(x=>x.replace(/^[•\-*]\s*/,'').trim()).filter(Boolean)

const figure=(text:string)=>Number(text.replace(/[,\s]/g,''))
const LINE=/^(.*?)[\s\-:]*(\d+(?:\.\d+)?)\s*(nos?\.?|mts?\.?|m|ls|sets?|units?)?\s*(?:@|at rate|rate)\s*(?:rs\.?|₹)?\s*([\d,]+)(?:\s*\/-)?(?:\s*\+\s*(?:erection\s*)?([\d,]+))?/i

interface Offer {title:string;customer:string;details:string;gstExtra:boolean;delivery:string;lines:QuoteLine[];unknown:string[]}

/** A cable is described from its size; anything else from the business's own saved products. */
function productFor(name:string,saved:OfferProduct[]):OfferProduct|undefined{
 const text=name.toLowerCase().replace(/sq\.?\s*mm/g,'sqmm')
 return cableProduct(text)??saved.find(p=>new RegExp(p.match).test(text))
}

/** Null when the text has no priced line in this short form, so that it goes to the assistant instead. */
export function parseOffer(input:string,products:OfferProduct[]=[]):Offer|null{
 const offer:Offer={title:'',customer:'',details:'',gstExtra:false,delivery:'',lines:[],unknown:[]}
 const details:string[]=[]
 let inTo=false,gstRate=18,heading=''
 for(const raw of input.split('\n')){
  const text=raw.replace(/^\s*(?:\d+[.)]\s+|[•*-]\s*)/,'').trim()
  if(!text){inTo=false;continue}
  const subject=text.match(/^(?:subject\s*[:\-]\s*)?(quotation for .+)$/i)??text.match(/^subject\s*[:\-]\s*(.+)$/i)
  const to=text.match(/^to\s*[:,\-]\s*(.*)$/i)??text.match(/^to$/i)
  const gstin=text.match(/gstin\s*[:\-]?\s*([0-9A-Z]{15})/i)
  const delivery=text.match(/^(?:delivery|time)\s*[:\-]\s*(.+)$/i)
  const line=text.match(LINE)
  if(line){
   inTo=false
   const [,name,qty,unit,rate,erection]=line,product=productFor(name,products)
   const extra=erection?figure(erection):0
   if(!product)offer.unknown.push(name.trim())
   offer.lines.push({...blankLine(),id:uid(),description:product?.title.replace('{kvar}',name.match(/(\d+)\s*kvar/i)?.[1]??'')??name.trim(),specification:product?.details??'',materials:product?.materials,section:heading||undefined,
    quantity:Number(qty),unit:product?.unit??(unit||'Nos'),rate:figure(rate)+extra,erectionRate:extra||undefined,tax:0})
  }else if(/transport|commissioning|loading|freight/i.test(text)&&/\d[\d,]{2,}/.test(text)){
   inTo=false
   const amount=text.match(/(\d[\d,]{2,})\D*$/)!
   offer.lines.push({...blankLine(),id:uid(),description:text.slice(0,amount.index).replace(/[\s\-:@=]+(?:rs\.?|₹)?\s*$/i,'').trim()||'Transport',section:CHARGES,quantity:1,unit:'LS',rate:figure(amount[1]),tax:0})
  }else if(/\bgst\b/i.test(text)&&!gstin){
   inTo=false
   offer.gstExtra=/extra/i.test(text)
   gstRate=Number(text.match(/(\d+(?:\.\d+)?)\s*%/)?.[1]??18)
  }else if(gstin){details.push('GSTIN: '+gstin[1].toUpperCase())}
  else if(subject){inTo=false;offer.title=subject[1].trim()}
  else if(delivery){inTo=false;offer.delivery=delivery[1].trim()}
  else if(to){
   inTo=true
   const [first,...rest]=(to[1]??'').split(',').map(x=>x.trim()).filter(Boolean)
   offer.customer=first??'';details.push(...rest)
  }else if(/^[a-z][a-z &/-]{1,60}:$/i.test(text)||/^([a-z &/-]+ section|cables?( terminations?)?)$/i.test(text)){
   // A heading is printed only when it is typed: "Cables", "Kitchen:".
   inTo=false
   heading=text.replace(/:$/,'').trim()
  }else if(inTo){if(offer.customer)details.push(text.replace(/,$/,''));else offer.customer=text.replace(/,$/,'')}
 }
 if(!offer.lines.some(l=>l.section!==CHARGES))return null
 if(!offer.gstExtra)offer.lines=offer.lines.map(l=>l.section===CHARGES?l:{...l,tax:gstRate})
 offer.details=details.join('\n')
 return offer
}

function offerTerms(o:Offer){
 const cables=o.lines.some(l=>/cable/i.test(l.description)),panels=o.lines.some(l=>/panel|feeder|distribution board|earthing for/i.test(l.description))
 return [
  o.gstExtra?'GST (@18%) extra will be applicable on the above-mentioned prices.':'GST (@18%) extra will be applicable as mentioned.',
  cables?'Payment terms: Panels Part: 50% advance along with purchase order, rest 50% at the time of panels dispatch. Cables Part: 50% of the supply part along with work order and rest 50% phase wise as per proforma invoice as per work done on a weekly basis.'
   :'Payment terms: 50% advance along with purchase order and rest 50% at the time of panel dispatch.',
  'The prices in the above quotation are valid till 15 days from the date of quote.',
  ...(cables?['Transportation extra will be charged as per actual.','All cables are of Havells/ Polycab make.']:[]),
  ...(panels?[`Time for panels manufacturing will be ${o.delivery||(cables?'3-4 weeks':'1 week – 10days')}.`]:o.delivery?[`Delivery time: ${o.delivery}.`]:[]),
 ].join('\n')
}

export function applyOffer(draft:QuoteDraft,o:Offer,validUntil:string):QuoteDraft{
 return {...draft,title:o.title||'Quotation for Electrical Work',customer:o.customer||draft.customer,customerDetails:o.details||draft.customerDetails,terms:offerTerms(o),notes:'',milestones:'',
  discount:0,categoryDiscount:undefined,taxInclusive:false,round:false,advance:0,validUntil,
  packages:[{...draft.packages[0],warranty:'',lines:o.lines}]}
}
