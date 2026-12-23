import {day} from '../operations-data'
import type {Lead} from '../crm'
import type {CustomerType,QuoteDraft,QuoteTemplate,QuoteTheme} from './contracts'
import {createDraft} from './model'
import {categoryDiscountOf} from './quote-pricing'
import type {QuotationProfile} from '../api/quotations'

/** The document looks. Each is a set of rules in app/quote-themes.css and a branch in quote-export.tsx; add one in all three places. */
export const THEMES:{key:QuoteTheme;name:string;description:string;serif?:boolean;design?:boolean}[]=[
 {key:'starlight',name:'Starlight studio',description:'Night-sky header, serif headings, plum table',design:true},
 {key:'greenfield',name:'Greenfield',description:'Logo and address on top, green table, signature lines',design:true},
 {key:'teal',name:'Teal services',description:'Service table, beige band, prepared-by signature',design:true},
 {key:'redcorner',name:'Red corner',description:'Red and dark corners, boxed table and totals',design:true},
 {key:'orange',name:'Orange studio',description:'Orange title pill, service table with total row',design:true},
 {key:'classic',name:'Classic',description:'Accent line on top, light table'},
 {key:'modern',name:'Modern',description:'Coloured header block, soft rows'},
 {key:'ledger',name:'Ledger',description:'Full grid, like a tax invoice'},
 {key:'elegant',name:'Elegant',description:'Centred serif letterhead',serif:true},
 {key:'bold',name:'Bold',description:'Large title and a filled total'},
 {key:'minimal',name:'Minimal',description:'Black on white, thin lines'},
]

/** The five template designs, which have their own layouts (quote-layouts.tsx and quote-layout-pdf.ts). */
export const DESIGNS=THEMES.filter(t=>t.design)
export type DesignKey='starlight'|'greenfield'|'teal'|'redcorner'|'orange'
export const designOf=(key?:QuoteTheme)=>DESIGNS.find(t=>t.key===key)?.key as DesignKey|undefined

/** Fonts found on most computers; downloads use the nearest built-in face. */
export const FONTS=[['arial','Arial'],['calibri','Calibri'],['georgia','Georgia'],['times','Times New Roman'],['verdana','Verdana']] as const
export const TEXT_SIZES=[1.1,1,0.9,0.8,0.7]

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
  taxConditions:p.taxConditions.enabled&&p.taxConditions.text||undefined,exclusiveTerms:p.exclusiveTerms.enabled&&p.exclusiveTerms.text||undefined,
  headerFields:p.headerFields,footerFields:p.footerFields,footerStyle:p.footerStyle,logoFileId:p.logoFileId,watermark:watermarkOf(p),
  logoPosition:'Left',signature:p.signatory,paper:'A4',margin:16,typeface:'Sans',showTax:p.showTax,
 },p.theme)
}

/** An existing quotation brought up to today's rules, when the member asks for it: images, wording and category discount. */
export function withCurrentRules(draft:QuoteDraft,p:QuotationProfile):QuoteDraft{
 const t=profileTemplate(p,draft.template.businessName??'')
 return {...draft,categoryDiscount:categoryDiscountOf(p.customerTypes,draft.customerType),
  template:{...draft.template,logoFileId:t.logoFileId,logoData:undefined,watermark:t.watermark,taxConditions:t.taxConditions,exclusiveTerms:t.exclusiveTerms}}
}

/** Rules as the demo keeps them: the logo is in the browser, not a stored file. */
export type RulesProfile=QuotationProfile&{logoData?:string}

export const DEMO_PROFILE:RulesProfile={
 configured:false,businessName:'',contact:'',phone:'',email:'',website:'',taxId:'',bankDetails:'',signatory:'',logoFileId:null,
 headerFields:['contact','taxId'],footerFields:['phone','email','website','contact'],footerStyle:'band',
 watermark:{enabled:false,fileId:null,position:'center',scale:60,opacity:8},theme:'classic',color:'#1f4e79',showTax:true,taxInclusive:false,
 defaultTaxPercent:null,validityDays:30,terms:'',paymentSchedule:'',footer:'',customerTypes:DEFAULT_CUSTOMER_TYPES,
 taxConditions:{enabled:false,text:''},exclusiveTerms:{enabled:false,text:''},rules:'',style:'',
}

/** The demo's rules on a quotation: logo, watermark, wording and category discount. */
export function withDemoRules(draft:QuoteDraft,p:RulesProfile):QuoteDraft{
 const {enabled,position,scale,opacity}=p.watermark,marked=enabled&&!!p.logoData
 return {...draft,categoryDiscount:categoryDiscountOf(p.customerTypes,draft.customerType),
  template:{...draft.template,logoData:p.logoData,logoFileId:null,watermark:marked?{fileId:'demo-logo',position,scale,opacity}:null,watermarkData:marked?p.logoData:undefined,
   taxConditions:p.taxConditions.enabled&&p.taxConditions.text||undefined,exclusiveTerms:p.exclusiveTerms.enabled&&p.exclusiveTerms.text||undefined}}
}

export function profileDraft(p:QuotationProfile,org:string,lead?:Lead):QuoteDraft{
 return {...createDraft(lead,profileTemplate(p,org)),validUntil:day(p.validityDays),milestones:p.paymentSchedule,taxInclusive:p.taxInclusive,customerType:p.customerTypes[0]?.key,categoryDiscount:categoryDiscountOf(p.customerTypes)}
}
