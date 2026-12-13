import type {QuoteTemplate} from './contracts'

export type Brand={name:string;logoData?:string;logoName?:string;contact?:string}
type Starter={id:string;label:string;fit:string;color:string;typeface:'Sans'|'Serif';logoPosition:'Left'|'Right';header:string;footer:string;terms:string;showTax:boolean;signature:string}

const starters:Starter[]=[
 {id:'professional',label:'Professional services',fit:'Consulting, legal, accounting',color:'#1f4e79',typeface:'Serif',logoPosition:'Left',header:'Proposal',footer:'Thank you for the opportunity to work with you.',terms:'Fees are due as per the milestone schedule. Work begins on written acceptance.',showTax:true,signature:'Partner'},
 {id:'real-estate',label:'Real estate offer',fit:'Plots, flats, villas, leasing',color:'#0f766e',typeface:'Sans',logoPosition:'Left',header:'Property cost sheet',footer:'Prices and availability are valid until the date shown.',terms:'Booking amount is adjustable against the final price. Registration and taxes as applicable.',showTax:true,signature:'Sales manager'},
 {id:'interiors',label:'Interiors and renovation',fit:'Interior design, fit-outs, repairs',color:'#9a3412',typeface:'Serif',logoPosition:'Right',header:'Design and build estimate',footer:'We will confirm material choices before work starts.',terms:'50% advance, 40% on material delivery, 10% on handover. Variations are quoted in writing.',showTax:true,signature:'Project lead'},
 {id:'construction',label:'Construction and contracting',fit:'Civil, electrical, plumbing',color:'#b45309',typeface:'Sans',logoPosition:'Left',header:'Bill of quantities',footer:'Rates are fixed for the validity period.',terms:'Payment on measured progress. Site access and utilities provided by the client.',showTax:true,signature:'Contracts manager'},
 {id:'education',label:'Education and admissions',fit:'Schools, coaching, courses',color:'#4338ca',typeface:'Sans',logoPosition:'Left',header:'Fee proposal',footer:'We look forward to welcoming you.',terms:'Seat is held for 7 days after this proposal. Fees are refundable as per the published policy.',showTax:false,signature:'Admissions office'},
 {id:'healthcare',label:'Clinic and wellness',fit:'Treatment plans, packages',color:'#0e7490',typeface:'Sans',logoPosition:'Left',header:'Treatment plan and estimate',footer:'This estimate is not a medical guarantee.',terms:'Final cost depends on clinical findings. Package validity is stated on this document.',showTax:false,signature:'Consulting doctor'},
 {id:'events',label:'Events and hospitality',fit:'Weddings, corporate events, catering',color:'#be185d',typeface:'Serif',logoPosition:'Right',header:'Event quotation',footer:'Dates are held for 5 days without an advance.',terms:'30% advance confirms the date. Guest count is final 7 days before the event.',showTax:true,signature:'Event manager'},
 {id:'retail',label:'Products and wholesale',fit:'Supply, distribution, retail orders',color:'#15803d',typeface:'Sans',logoPosition:'Left',header:'Price quotation',footer:'Prices exclude transport unless stated.',terms:'Delivery within the stated lead time after payment. Goods returnable only if defective.',showTax:true,signature:'Sales executive'},
 {id:'agency',label:'Agency and creative',fit:'Marketing, design, software',color:'#6d28d9',typeface:'Sans',logoPosition:'Right',header:'Scope and pricing',footer:'Timelines start once assets and approvals are received.',terms:'Two revision rounds included. Extra rounds are billed at the stated hourly rate.',showTax:true,signature:'Account director'},
 {id:'quick',label:'Quick estimate',fit:'One-page rough price, any business',color:'#374151',typeface:'Sans',logoPosition:'Left',header:'Estimate',footer:'This is an estimate. A final quotation follows after review.',terms:'Estimate valid through the date shown. Final price may change after inspection.',showTax:false,signature:'Authorised person'},
]

export const templateChoices=starters.map(({id,label,fit,color})=>({id,label,fit,color}))

export function brandedTemplate(id:string,brand:Brand):QuoteTemplate{
 const s=starters.find(x=>x.id===id)??starters[0]
 return {id:'starter-'+s.id,name:s.label,version:1,status:'Active',header:s.header,footer:s.footer,terms:s.terms,color:s.color,businessName:brand.name,businessContact:brand.contact,logoName:brand.logoName||brand.name,logoData:brand.logoData,logoPosition:s.logoPosition,signature:s.signature,paper:'A4',margin:16,typeface:s.typeface,showTax:s.showTax}
}
