'use client'
import Image from 'next/image'
import {useState} from 'react'
import {RiArrowLeftLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {Input} from '@/components/base/input/input'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {NumberField} from '@/components/base/number-field/number-field'
import {Switch} from '@/components/base/switch/switch'
import {useStoredImage} from '../api/stored-files'
import {blankLine,canApprove} from './model'
import {useQuoteDesk} from './quote-desk'
import {SplitPane} from './split-pane'
import {DocumentPreview} from './quote-document'
import {profileDraft,withDemoRules,withTheme,type RulesProfile} from './quote-themes'
import {Empty,Feedback,Heading,navigate,Section,useFeedback} from './ui'

const IMAGES=['png','jpg','jpeg','webp'],IMAGE_BYTES=10*1024*1024

/** Business-wide quotation settings. New quotations take them; saved quotations keep their own copy. */
export function QuoteRules({embedded}:{embedded?:boolean}={}){
 const {rules,role,loading}=useQuoteDesk()
 const back=()=>navigate('quotes')
 if(loading)return <p role="status" className="muted">Loading rules…</p>
 if(!rules)return <Empty text="The rules could not be loaded." action={back} label="Back to quotations"/>
 if(!canApprove(role))return <Empty text="Only an owner or administrator can change the quotation rules." action={back} label="Back to quotations"/>
 return <RulesForm rules={rules} embedded={embedded}/>
}

function RulesForm({rules,embedded}:{rules:NonNullable<ReturnType<typeof useQuoteDesk>['rules']>;embedded?:boolean}){
 const {workspace,notify,live}=useQuoteDesk(),feedback=useFeedback()
 const [p,setP]=useState(rules.profile),[done,setDone]=useState(false)
 const set=(patch:Partial<RulesProfile>)=>{setDone(false);setP(old=>({...old,...patch}))}
 const logo=useStoredImage(p.logoFileId)??p.logoData,hasLogo=!!(p.logoFileId||p.logoData)
 const mark=p.watermark
 const save=()=>feedback.run(async()=>{await rules.save(p);setDone(true);notify('Quotation rules saved')})
 const wording=(key:'taxConditions'|'exclusiveTerms',title:string,sub:string,placeholder:string)=><Section title={title} sub={sub}><div className="business-form">
  <Switch isSelected={p[key].enabled} onChange={enabled=>set({[key]:{...p[key],enabled}})}>{'Print '+title.toLowerCase()}</Switch>
  <label>{title} text{!p[key].enabled&&' (switch it on to write)'}<textarea rows={4} maxLength={4000} disabled={!p[key].enabled} placeholder={placeholder} value={p[key].text} onChange={e=>set({[key]:{...p[key],text:e.target.value}})}/></label>
 </div></Section>
 let sample=profileDraft(p,workspace.org)
 if(!live)sample=withDemoRules(sample,p)
 sample.title='Sample quotation';sample.customer='Customer name'
 sample.template=withTheme(sample.template,p.theme)
 sample.packages[0].lines=[{...blankLine(),id:'a',description:'Sample item',quantity:10,rate:1200,tax:18}]
 return <div className="business-page">
  {embedded?<div><Button disabled={feedback.busy} onClick={()=>void save()}>Save rules</Button></div>:<Heading title="Quotation rules" description="Set these once. Every new quotation uses them, in every template." actions={<><Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={()=>navigate('quotes')}>Quotations</Button><Button disabled={feedback.busy} onClick={()=>void save()}>Save rules</Button></>}/>}
  <Feedback {...feedback}/>
  {done&&<p role="status">Rules saved.</p>}
  <SplitPane store="quote-rules-split" initial={45} left={<div className="business-sidebar">
   <Section title="Business details" sub="Printed on every quotation. Only what you fill in is shown."><div className="business-form">
    <Input label="Business name" value={p.businessName} maxLength={120} onChange={businessName=>set({businessName})}/>
    <label>Business address<textarea rows={3} maxLength={300} value={p.contact} onChange={e=>set({contact:e.target.value})}/></label>
    <div className="form-grid"><Input label="Phone" value={p.phone} maxLength={60} onChange={phone=>set({phone})}/><Input label="Email" type="email" value={p.email} maxLength={120} onChange={email=>set({email:email.trim()})}/></div>
    <Input label="GSTIN" value={p.taxId} maxLength={40} onChange={taxId=>set({taxId})}/>
   </div></Section>
   <Section title="Business logo" sub="Printed on every quotation, in proportion."><div className="business-form">
    {hasLogo&&<>{logo&&<Image unoptimized src={logo} alt="Your business logo" width={241} height={97} style={{width:'auto',height:'auto',maxWidth:240,maxHeight:96,objectFit:'contain'}}/>}<div><Button size="small" variant="secondary" onClick={()=>set({logoFileId:null,logoData:undefined})}>Remove logo</Button></div><p className="muted">Upload another image to replace it.</p></>}
    <FileUpload key={p.logoFileId??p.logoData?.length??'none'} allowedExtensions={IMAGES} maxBytes={IMAGE_BYTES} onUploadComplete={file=>void feedback.run(async()=>set(await rules.logo(file)))}/>
   </div></Section>
   <Section title="Watermark" sub="A pale copy of the logo behind the content."><div className="business-form">
    <Switch isSelected={mark.enabled} onChange={enabled=>set({watermark:{...mark,enabled}})}>Print the watermark</Switch>
    {mark.enabled&&!mark.fileId&&!hasLogo&&<p className="muted">Upload a logo to see the watermark.</p>}
    {mark.fileId&&<><p className="muted">A separate watermark image from Quotation setup is in use.</p><div><Button size="small" variant="secondary" onClick={()=>set({watermark:{...mark,fileId:null}})}>Use the logo instead</Button></div></>}
   </div></Section>
   {!live&&<p className="muted">Demo: these rules are kept in this browser only.</p>}
   {wording('taxConditions','Tax and conditions','GST details, tax applicability and payment-related tax conditions.','For example: GSTIN …; GST as applicable on the date of invoice.')}
   {wording('exclusiveTerms','Exclusive terms','Your own special clauses. Switched separately from tax and conditions.','For example: custom-made items cannot be returned.')}
   <Section title="Customer category discounts" sub="Applied once to the whole quotation, apart from any overall discount. A fixed category price is not discounted again."><div className="business-form">
    {p.customerTypes.map((type,i)=><NumberField key={type.key} label={`${type.name} discount (%)`} minValue={0} maxValue={100} value={type.discountPercent} onChange={value=>set({customerTypes:p.customerTypes.map((t,j)=>j===i?{...t,discountPercent:Number.isFinite(value)?value:0}:t)})}/>)}
   </div></Section>
  </div>} right={<div className="qs-theme-side"><DocumentPreview brand={workspace.org} number="Sample" draft={sample} pkg={sample.packages[0]}/></div>}/>
 </div>
}
