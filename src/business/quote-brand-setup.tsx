'use client'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {Button} from '@/components/base/buttons/button'
import {Input} from '@/components/base/input/input'
import {NumberField} from '@/components/base/number-field/number-field'
import {Select,SelectItem} from '@/components/base/select/select'
import {Switch} from '@/components/base/switch/switch'
import type {LiveQuotes,QuotationProfile} from '../api/quotations'
import {IDENTITY_LABELS} from './quote-identity'
import {Section} from './ui'

const IMAGES=['png','jpg','jpeg','webp'],IMAGE_BYTES=10*1024*1024
const FIELDS=Object.keys(IDENTITY_LABELS) as (keyof typeof IDENTITY_LABELS)[]
type Profile=QuotationProfile
type Props={p:Profile;set:(patch:Partial<Profile>)=>void;live:LiveQuotes;run:(work:()=>Promise<unknown>)=>Promise<void>}

/** Who the business is and what every page carries: details, logo, footer and watermark. All of it is optional. */
export function BrandSetup({p,set,live,run}:Props){
 const upload=(save:(id:string)=>void)=>(file:File)=>void run(async()=>save((await live.uploadImage(file)).id))
 const mark=p.watermark
 const choose=(label:string,key:'headerFields'|'footerFields')=><fieldset className="qs-checks"><legend>{label}</legend>{FIELDS.map(f=><label key={f}><input type="checkbox" checked={p[key].includes(f)} onChange={e=>set({[key]:FIELDS.filter(x=>x===f?e.target.checked:p[key].includes(x))})}/> {IDENTITY_LABELS[f]}</label>)}</fieldset>
 return <>
  <Section title="Your business" sub="All optional. Only what you fill in is printed."><div className="business-form">
   <Input label="Business name" value={p.businessName} maxLength={120} onChange={businessName=>set({businessName})}/>
   <label>Address<textarea rows={2} maxLength={300} value={p.contact} onChange={e=>set({contact:e.target.value})}/></label>
   <div className="form-grid"><Input label="Phone" value={p.phone} maxLength={60} onChange={phone=>set({phone})}/><Input label="Email" type="email" value={p.email} maxLength={120} onChange={email=>set({email:email.trim()})}/></div>
   <div className="form-grid"><Input label="Website" value={p.website} maxLength={120} onChange={website=>set({website})}/><Input label="GSTIN" value={p.taxId} maxLength={40} onChange={taxId=>set({taxId})}/></div>
   <label>Bank details for payment<textarea rows={3} maxLength={500} value={p.bankDetails} onChange={e=>set({bankDetails:e.target.value})}/></label>
   <Input label="Signed by" value={p.signatory} maxLength={120} onChange={signatory=>set({signatory})}/>
  </div></Section>
  <Section title="Logo"><div className="business-form">
   {p.logoFileId?<div><Button size="small" variant="secondary" onClick={()=>set({logoFileId:null})}>Remove logo</Button></div>:<FileUpload allowedExtensions={IMAGES} maxBytes={IMAGE_BYTES} onUploadComplete={upload(logoFileId=>set({logoFileId}))}/>}
   {choose('Print under the business name','headerFields')}
  </div></Section>
  <Section title="Footer" sub="At the bottom of every page."><div className="business-form">
   <Select label="Footer style" value={p.footerStyle} onChange={key=>{if(key!==null)set({footerStyle:key as Profile['footerStyle']})}}><SelectItem id="band">Coloured band across the page</SelectItem><SelectItem id="line">Thin line</SelectItem><SelectItem id="none">No page footer</SelectItem></Select>
   {p.footerStyle!=='none'&&choose('Print in the footer','footerFields')}
   <Input label="Closing line" value={p.footer} maxLength={500} onChange={footer=>set({footer})}/>
  </div></Section>
  <Section title="Watermark" sub="A pale image behind the text on every page."><div className="business-form">
   <Switch isSelected={mark.enabled} onChange={enabled=>set({watermark:{...mark,enabled}})}>Print a watermark</Switch>
   {mark.enabled&&<>
    {!mark.fileId&&<p className="muted">{p.logoFileId?'Your logo is used. Upload another image to use that instead.':'Upload your logo above, or an image just for the watermark.'}</p>}
    {mark.fileId?<div><Button size="small" variant="secondary" onClick={()=>set({watermark:{...mark,fileId:null}})}>Use the logo instead</Button></div>:<FileUpload allowedExtensions={IMAGES} maxBytes={IMAGE_BYTES} onUploadComplete={upload(fileId=>set({watermark:{...mark,fileId}}))}/>}
    <Select label="Position" value={mark.position} onChange={key=>{if(key!==null)set({watermark:{...mark,position:key as typeof mark.position}})}}><SelectItem id="top">Upper part of the page</SelectItem><SelectItem id="center">Centre</SelectItem><SelectItem id="bottom">Lower part of the page</SelectItem></Select>
    <div className="form-grid"><NumberField label="Width (% of the page)" minValue={20} maxValue={100} step={5} value={mark.scale} onChange={scale=>set({watermark:{...mark,scale:Number.isFinite(scale)?scale:60}})}/><NumberField label="Strength (%)" minValue={3} maxValue={25} value={mark.opacity} onChange={opacity=>set({watermark:{...mark,opacity:Number.isFinite(opacity)?opacity:8}})}/></div>
   </>}
  </div></Section>
 </>
}
