import type {IdentityField,QuoteTemplate} from './contracts'

export const IDENTITY_LABELS:Record<IdentityField,string>={contact:'Address',phone:'Phone',email:'Email',website:'Website',taxId:'GSTIN'}
/** Vertical middle of the watermark on a page. The same in the preview, the PDF and Word. */
export const WATERMARK_AT={top:0.27,center:0.5,bottom:0.73} as const

const valueOf=(t:QuoteTemplate,field:IdentityField)=>({contact:t.businessContact,phone:t.phone,email:t.email,website:t.website,taxId:t.taxId&&'GSTIN '+t.taxId})[field]
const lines=(t:QuoteTemplate,fields:IdentityField[])=>fields.map(f=>valueOf(t,f)?.trim()).filter((v):v is string=>!!v)

/** Business details printed under the name. Documents saved before the choice existed show what they always did. */
export const headerLines=(t:QuoteTemplate)=>lines(t,t.headerFields??['contact','taxId'])
/** Business details at the bottom of every page; empty when there is no page footer. */
export const footerLines=(t:QuoteTemplate)=>!t.footerStyle||t.footerStyle==='none'?[]:lines(t,t.footerFields??[])
