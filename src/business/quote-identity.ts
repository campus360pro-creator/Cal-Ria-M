import {calculate,lineAmounts} from './quote-pricing'
import type {IdentityField,QuoteDraft,QuotePackage,QuoteTemplate} from './contracts'

export const IDENTITY_LABELS:Record<IdentityField,string>={contact:'Address',phone:'Phone',email:'Email',website:'Website',taxId:'GSTIN'}
/** Vertical middle of the watermark on a page. The same in the preview, the PDF and Word. */
export const WATERMARK_AT={top:0.27,center:0.5,bottom:0.73} as const

const valueOf=(t:QuoteTemplate,field:IdentityField)=>({contact:t.businessContact,phone:t.phone,email:t.email,website:t.website,taxId:t.taxId&&'GSTIN '+t.taxId})[field]
const lines=(t:QuoteTemplate,fields:IdentityField[])=>fields.map(f=>valueOf(t,f)?.trim()).filter((v):v is string=>!!v)

/** Business details printed under the name. Documents saved before the choice existed show what they always did. */
export const headerLines=(t:QuoteTemplate)=>lines(t,t.headerFields??['contact','taxId'])
/** Business details at the bottom of every page; empty when there is no page footer. */
export const footerLines=(t:QuoteTemplate)=>!t.footerStyle||t.footerStyle==='none'?[]:lines(t,t.footerFields??[])

export interface TotalRow {key:string;label:string;amount:number}
/** The total under the items: the amounts of the included lines, as the table shows them. */
export const itemsTotal=(pkg:QuotePackage)=>pkg.lines.filter(l=>!l.optional).reduce((paise,l)=>paise+Math.round(lineAmounts(l).amount*100),0)/100

/** Discounts and tax between the table's total and the final total, the same on screen and in every download. */
export function totalRows(draft:QuoteDraft,pkg:QuotePackage):TotalRow[]{
 const t=calculate(draft,pkg),category=draft.categoryDiscount
 const row=(key:string,label:string,amount:number):TotalRow[]=>amount?[{key,label,amount}]:[]
 return [
  // With GST inside the rates the sum is shown from the value before tax, so that it adds up.
  ...(draft.taxInclusive?[{key:'subtotal',label:'Value before GST',amount:Math.round((t.subtotal-t.itemDiscount)*100)/100}]:[]),
  ...row('category',category?`${category.name} discount ${category.percent}%`:'Category discount',-t.categoryDiscount),
  ...row('overall',`Overall discount ${draft.discount}%`,-t.overallDiscount),
  ...t.taxes.flatMap(x=>row('gst'+x.rate,`GST at ${x.rate}%`,x.amount)),
  ...row('rounding','Rounding',t.rounding),
 ]
}

/** The titled wording printed after the totals; only those with text. */
export const wordingBlocks=(draft:QuoteDraft,pkg:QuotePackage):[string,string][]=>([
 ['Payment schedule',draft.milestones],['Warranty',pkg.warranty],['Terms and conditions',draft.terms],
 ['Tax and conditions',draft.template.taxConditions],['Exclusive terms',draft.template.exclusiveTerms],['Notes',draft.notes],
] as [string,string|undefined][]).filter((row):row is [string,string]=>!!row[1])
