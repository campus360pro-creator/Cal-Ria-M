import {day} from '../operations-data'
import type {Lead} from '../crm'
import type {CustomerType,QuoteDraft,QuoteTemplate,QuoteTheme} from './contracts'
import {createDraft} from './model'
import type {QuotationProfile} from '../api/quotations'

/** The document looks. Each is a set of rules in app/quote-themes.css and a branch in quote-export.tsx; add one in all three places. */
export const THEMES:{key:QuoteTheme;name:string;description:string;serif?:boolean}[]=[
 {key:'classic',name:'Classic',description:'Accent line on top, light table'},
 {key:'modern',name:'Modern',description:'Coloured header block, soft rows'},
 {key:'ledger',name:'Ledger',description:'Full grid, like a tax invoice'},
 {key:'elegant',name:'Elegant',description:'Centred serif letterhead',serif:true},
 {key:'bold',name:'Bold',description:'Large title and a filled total'},
 {key:'minimal',name:'Minimal',description:'Black on white, thin lines'},
]

/** Text colour that stays readable on the chosen accent. */
export function onAccent(color:string){
 const [r,g,b]=[1,3,5].map(i=>{const c=parseInt(color.slice(i,i+2),16)/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4})
 return 0.2126*r+0.7152*g+0.0722*b>0.4?'#14161c':'#ffffff'
}

export function withTheme(template:QuoteTemplate,key:QuoteTheme):QuoteTemplate{
 const theme=THEMES.find(t=>t.key===key)??THEMES[0]
 return {...template,theme:theme.key,typeface:theme.serif?'Serif':'Sans'}
}

/** Used in the demo, where there is no saved setup. */
export const DEFAULT_CUSTOMER_TYPES:CustomerType[]=[
 {key:'retail',name:'Retail customer',discountPercent:0},
 {key:'trade',name:'Designer or contractor',discountPercent:0},
 {key:'wholesale',name:'Wholesale',discountPercent:0},
]

/** The watermark of new quotations: its own image, or the logo. None when it is off or there is no image. */
function watermarkOf({watermark:w,logoFileId}:QuotationProfile){
 const fileId=w.fileId??logoFileId
 return w.enabled&&fileId?{fileId,position:w.position,scale:w.scale,opacity:w.opacity}:null
}

/** The printed identity and look from the quotation setup. */
export function profileTemplate(p:QuotationProfile,org:string):QuoteTemplate{
 const name=p.businessName||org
 return withTheme({
  id:'profile',name:'Quotation setup',version:1,status:'Active',header:'Quotation',footer:p.footer,terms:p.terms,color:p.color,
  logoName:name,businessName:name,businessContact:p.contact||undefined,phone:p.phone||undefined,email:p.email||undefined,website:p.website||undefined,taxId:p.taxId||undefined,bankDetails:p.bankDetails||undefined,
  headerFields:p.headerFields,footerFields:p.footerFields,footerStyle:p.footerStyle,logoFileId:p.logoFileId,watermark:watermarkOf(p),
  logoPosition:'Left',signature:p.signatory,paper:'A4',margin:16,typeface:'Sans',showTax:p.showTax,
 },p.theme)
}

export function profileDraft(p:QuotationProfile,org:string,lead?:Lead):QuoteDraft{
 return {...createDraft(lead,profileTemplate(p,org)),validUntil:day(p.validityDays),milestones:p.paymentSchedule,taxInclusive:p.taxInclusive,customerType:p.customerTypes[0]?.key}
}
